#!/usr/bin/env ruby
# frozen_string_literal: true

# Alpenglow Studio — a dependency-free editor server for the Alpenglow site.
#
#   ruby server.rb
#
# The server uses Ruby's standard library only (WEBrick + OpenSSL). It stores
# content in data/content.json, accounts in data/users.json, snapshots in
# data/revisions/ and uploads in assets/uploads/. The public page reads a
# generated assets/js/content.js file, so it also works from file:// without
# the server running.

require "base64"
require "cgi"
require "fileutils"
require "json"
require "openssl"
require "securerandom"
require "time"
require "uri"
require "webrick"

ROOT = File.expand_path(__dir__)
ASSETS_DIR = File.join(ROOT, "assets")
DATA_DIR = File.expand_path(ENV["ALPENGLOW_DATA_DIR"] || File.join(ROOT, "data"))
UPLOADS_DIR = File.expand_path(ENV["ALPENGLOW_UPLOADS_DIR"] || File.join(ASSETS_DIR, "uploads"))
REVISIONS_DIR = File.join(DATA_DIR, "revisions")
BACKUPS_DIR = File.join(DATA_DIR, "backups")
CONTENT_FILE = File.join(DATA_DIR, "content.json")
CONTENT_SEED = File.join(ROOT, "content.seed.json")
CONTENT_JS = File.join(ASSETS_DIR, "js", "content.js")
USERS_FILE = File.join(DATA_DIR, "users.json")
REVISION_INDEX = File.join(REVISIONS_DIR, "index.json")
SESSION_SECRET_FILE = File.join(DATA_DIR, ".session-secret")

COOKIE_NAME = "alpenglow_session"
SESSION_TTL = 30 * 24 * 60 * 60
MAX_USERS = 3
# Optional shared code for self-service account creation. Leave unset to let
# the first three people who open /admin claim the seats.
SIGNUP_CODE = ENV["ALPENGLOW_SIGNUP_CODE"].to_s
MAX_CONTENT_BYTES = 3_000_000
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
PBKDF2_ITERATIONS = 210_000
PORT = (ENV["PORT"] || 4173).to_i
BIND = ENV["BIND"] || "127.0.0.1"

MIME_TYPES = {
  ".html" => "text/html; charset=utf-8",
  ".css" => "text/css; charset=utf-8",
  ".js" => "text/javascript; charset=utf-8",
  ".mjs" => "text/javascript; charset=utf-8",
  ".json" => "application/json; charset=utf-8",
  ".jpg" => "image/jpeg",
  ".jpeg" => "image/jpeg",
  ".png" => "image/png",
  ".webp" => "image/webp",
  ".gif" => "image/gif",
  ".svg" => "image/svg+xml",
  ".ico" => "image/x-icon",
  ".woff" => "font/woff",
  ".woff2" => "font/woff2",
  ".ttf" => "font/ttf",
  ".txt" => "text/plain; charset=utf-8",
  ".webmanifest" => "application/manifest+json"
}.freeze

STATIC_EXTENSIONS = %w[.html .css .js .mjs .jpg .jpeg .png .webp .gif .svg .ico .woff .woff2 .ttf .txt .webmanifest].freeze
IMAGE_EXTENSIONS = %w[.jpg .jpeg .png .webp .gif].freeze
IMAGE_MAGIC = {
  "jpg" => [0xFF, 0xD8, 0xFF].pack("C*"),
  "png" => [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A].pack("C*")
}.freeze

STORE_LOCK = Mutex.new
USERS_LOCK = Mutex.new
LOGIN_LOCK = Mutex.new
LOGIN_ATTEMPTS = {}

class ApiError < StandardError
  attr_reader :status

  def initialize(status, message)
    @status = status
    super(message)
  end
end

# --------------------------------------------------------------------------- #
# Utilities
# --------------------------------------------------------------------------- #

def now_iso
  Time.now.utc.iso8601
end

def atomic_write(path, data)
  FileUtils.mkdir_p(File.dirname(path))
  tmp = File.join(File.dirname(path), ".#{File.basename(path)}.#{Process.pid}.#{SecureRandom.hex(4)}.tmp")
  File.open(tmp, "wb") do |file|
    file.write(data)
    file.flush
    file.fsync
  end
  File.rename(tmp, path)
ensure
  File.delete(tmp) if tmp && File.exist?(tmp)
end

def secure_compare(left, right)
  left = left.to_s
  right = right.to_s
  return false unless left.bytesize == right.bytesize

  result = 0
  left.bytes.each_with_index { |byte, index| result |= byte ^ right.bytes[index] }
  result.zero?
end

def json_response(res, status, payload)
  res.status = status
  res["Content-Type"] = "application/json; charset=utf-8"
  res["Cache-Control"] = "no-store"
  res.body = JSON.generate(payload)
end

def plain_response(res, status, text)
  res.status = status
  res["Content-Type"] = "text/plain; charset=utf-8"
  res["Cache-Control"] = "no-store"
  res.body = text
end

def read_json_body(req, max_bytes = MAX_CONTENT_BYTES)
  content_type = req["content-type"].to_s
  unless content_type.include?("application/json")
    raise ApiError.new(415, "Send this request as application/json.")
  end

  length = req["content-length"].to_i
  if length > max_bytes
    raise ApiError.new(413, "That request is too large.")
  end

  body = req.body
  raise ApiError.new(400, "Missing request body.") if body.nil? || body.empty?

  body = body.dup.force_encoding(Encoding::UTF_8)
  raise ApiError.new(400, "Request body must be UTF-8.") unless body.valid_encoding?

  begin
    JSON.parse(body)
  rescue JSON::ParserError
    raise ApiError.new(400, "Invalid JSON.")
  end
end

def client_ip(req)
  req.peeraddr[3]
rescue StandardError
  "unknown"
end

def verify_csrf!(req)
  unless req["x-alpenglow"] == "1"
    raise ApiError.new(403, "Missing editor request header.")
  end

  origin = req["origin"].to_s
  return if origin.empty?

  begin
    uri = URI.parse(origin)
    host = req["host"].to_s.split(":").first
    return if uri.host == host
  rescue URI::InvalidURIError
    nil
  end
  raise ApiError.new(403, "Cross-site request refused.")
end

def add_security_headers(res)
  res["X-Content-Type-Options"] = "nosniff"
  res["Referrer-Policy"] = "strict-origin-when-cross-origin"
  res["X-Frame-Options"] = "SAMEORIGIN"
  res["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
  res["Content-Security-Policy"] = [
    "default-src 'self'",
    "img-src 'self' data:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "script-src 'self' 'unsafe-inline'",
    "connect-src 'self'",
    "frame-src 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'"
  ].join("; ")
end

# --------------------------------------------------------------------------- #
# Content store
# --------------------------------------------------------------------------- #

def ensure_directories
  [DATA_DIR, REVISIONS_DIR, BACKUPS_DIR, UPLOADS_DIR, File.dirname(CONTENT_JS)].each do |dir|
    FileUtils.mkdir_p(dir)
  end
  FileUtils.chmod(0o700, DATA_DIR) rescue nil
  FileUtils.chmod(0o600, SESSION_SECRET_FILE) rescue nil
end

def load_content
  unless File.exist?(CONTENT_FILE)
    raise "Missing content.seed.json" unless File.exist?(CONTENT_SEED)
    atomic_write(CONTENT_FILE, File.binread(CONTENT_SEED))
  end
  content = JSON.parse(File.read(CONTENT_FILE, encoding: Encoding::UTF_8))
  content["version"] = content["version"].to_i.nonzero? || 1
  content
end

def write_content_js(content)
  json = JSON.pretty_generate(content)
  json = json.gsub("<", "\\u003c")
  json = json.gsub("\u2028", "\\u2028").gsub("\u2029", "\\u2029")
  header = "/* Generated from data/content.json by Alpenglow Studio. */\n"
  atomic_write(CONTENT_JS, "#{header}window.ALPENGLOW_CONTENT = #{json};\n")
end

def validate_content!(content)
  raise ApiError.new(422, "Content must be a JSON object.") unless content.is_a?(Hash)

  required = %w[site categories explore restaurants transport culture others seasons quote newsletter footer ui]
  required.each do |key|
    raise ApiError.new(422, "The “#{key}” section is missing.") unless content[key].is_a?(Hash)
  end

  title = content.dig("site", "title").to_s.strip
  raise ApiError.new(422, "The site title cannot be empty.") if title.empty?

  labels = content.dig("explore", "categoryLabels")
  raise ApiError.new(422, "Category labels are missing.") unless labels.is_a?(Hash) && !labels.empty?

  places = content.dig("explore", "places")
  raise ApiError.new(422, "Places must be a list.") unless places.is_a?(Array)
  raise ApiError.new(422, "Too many places (300 maximum).") if places.length > 300

  seen = {}
  places.each_with_index do |place, index|
    number = index + 1
    raise ApiError.new(422, "Place #{number} is not an object.") unless place.is_a?(Hash)

    id = place["id"].to_s
    unless id.match?(/\A[a-z0-9][a-z0-9-]{1,63}\z/)
      raise ApiError.new(422, "Place #{number} needs a lowercase id using letters, numbers and hyphens.")
    end
    raise ApiError.new(422, "The place id “#{id}” is used twice.") if seen[id]
    seen[id] = true

    name = place["name"].to_s.strip
    raise ApiError.new(422, "Place #{number} needs a name.") if name.empty?

    category = place["category"].to_s
    unless labels.key?(category)
      raise ApiError.new(422, "Place “#{name}” has an unknown category.")
    end

    rating = place["rating"]
    unless rating.is_a?(Numeric) && rating >= 0 && rating <= 5
      raise ApiError.new(422, "Place “#{name}” needs a rating between 0 and 5.")
    end
  end

  seasons = content.dig("seasons", "items")
  raise ApiError.new(422, "Seasons must be a list.") unless seasons.is_a?(Array)

  reviews = content.dig("restaurants", "reviews")
  raise ApiError.new(422, "Restaurant reviews must be a list.") unless reviews.is_a?(Array)

  credits = content.dig("footer", "credits")
  raise ApiError.new(422, "Photo credits must be a list.") unless credits.is_a?(Array)

  true
end

def backup_current(content)
  stamp = Time.now.utc.strftime("%Y%m%dT%H%M%S")
  path = File.join(BACKUPS_DIR, "content-v#{content['version'].to_i}-#{stamp}-#{SecureRandom.hex(2)}.json")
  atomic_write(path, JSON.pretty_generate(content) + "\n")
  prune_backups
end

def prune_backups
  files = Dir.glob(File.join(BACKUPS_DIR, "content-*.json")).sort_by { |file| File.mtime(file) }.reverse
  files.drop(40).each { |file| File.delete(file) rescue nil }
end

def load_revision_index
  return [] unless File.exist?(REVISION_INDEX)
  parsed = JSON.parse(File.read(REVISION_INDEX, encoding: Encoding::UTF_8))
  list = parsed.is_a?(Hash) ? parsed["revisions"] : parsed
  list.is_a?(Array) ? list : []
rescue StandardError
  Dir.glob(File.join(REVISIONS_DIR, "*.json")).reject { |file| file == REVISION_INDEX }.map do |file|
    parsed = JSON.parse(File.read(file, encoding: Encoding::UTF_8)) rescue nil
    parsed && parsed["meta"]
  end.compact.sort_by { |meta| meta["savedAt"].to_s }.reverse
end

def append_revision(content, user, note)
  stamp = Time.now.utc
  id = "#{stamp.strftime('%Y%m%dT%H%M%S')}-#{SecureRandom.hex(3)}"
  meta = {
    "id" => id,
    "version" => content["version"].to_i,
    "savedAt" => stamp.iso8601,
    "savedBy" => user["name"].to_s,
    "note" => note.to_s.strip[0, 200]
  }
  revision = { "meta" => meta, "content" => content }
  atomic_write(File.join(REVISIONS_DIR, "#{id}.json"), JSON.pretty_generate(revision) + "\n")

  index = load_revision_index
  index.unshift(meta)
  index = index.first(60)
  atomic_write(REVISION_INDEX, JSON.pretty_generate({ "revisions" => index }) + "\n")

  keep = index.map { |entry| entry["id"] }
  Dir.glob(File.join(REVISIONS_DIR, "*.json")).each do |file|
    next if file == REVISION_INDEX
    file_id = File.basename(file, ".json")
    File.delete(file) unless keep.include?(file_id)
  end
  meta
end

def read_revision(id)
  unless id.to_s.match?(/\A[a-zA-Z0-9-]{4,80}\z/)
    raise ApiError.new(400, "Invalid revision id.")
  end
  path = File.join(REVISIONS_DIR, "#{id}.json")
  raise ApiError.new(404, "That revision no longer exists.") unless File.file?(path)
  JSON.parse(File.read(path, encoding: Encoding::UTF_8))
end

def commit_content(new_content, user, note, base_version)
  STORE_LOCK.synchronize do
    current = load_content
    if base_version.to_i != current["version"].to_i
      raise ApiError.new(409, "Someone else saved a newer version. Reload the editor and try again.")
    end

    validate_content!(new_content)
    clean = JSON.parse(JSON.generate(new_content))
    clean["version"] = current["version"].to_i + 1
    clean["updatedAt"] = now_iso
    clean["updatedBy"] = user["name"].to_s

    backup_current(current)
    atomic_write(CONTENT_FILE, JSON.pretty_generate(clean) + "\n")
    write_content_js(clean)
    revision = append_revision(clean, user, note)
    { content: clean, revision: revision }
  end
end

# --------------------------------------------------------------------------- #
# Accounts, sessions and passwords
# --------------------------------------------------------------------------- #

def load_users
  return [] unless File.exist?(USERS_FILE)
  parsed = JSON.parse(File.read(USERS_FILE, encoding: Encoding::UTF_8))
  users = parsed.is_a?(Hash) ? parsed["users"] : parsed
  raise "users.json is not a list" unless users.is_a?(Array)
  users
end

def save_users(users)
  atomic_write(USERS_FILE, JSON.pretty_generate({ "version" => 1, "users" => users }) + "\n")
end

def signup_code_required?
  !SIGNUP_CODE.empty?
end

def valid_signup_code?(value)
  return true unless signup_code_required?
  secure_compare(value.to_s, SIGNUP_CODE)
end

def public_user(user)
  {
    "id" => user["id"],
    "name" => user["name"],
    "username" => user["username"],
    "role" => user["role"],
    "createdAt" => user["createdAt"],
    "lastLoginAt" => user["lastLoginAt"]
  }
end

def find_user(users, id)
  users.find { |user| user["id"] == id }
end

def find_user_by_username(username)
  load_users.find { |user| user["username"].to_s.downcase == username.to_s.downcase }
end

def hash_password(password)
  salt = SecureRandom.random_bytes(16)
  digest = OpenSSL::PKCS5.pbkdf2_hmac(
    password.to_s,
    salt,
    PBKDF2_ITERATIONS,
    32,
    OpenSSL::Digest::SHA256.new
  )
  "pbkdf2_sha256$#{PBKDF2_ITERATIONS}$#{Base64.strict_encode64(salt)}$#{Base64.strict_encode64(digest)}"
end

def verify_password(password, stored)
  algorithm, iterations, salt_b64, digest_b64 = stored.to_s.split("$", 4)
  return false unless algorithm == "pbkdf2_sha256" && iterations && salt_b64 && digest_b64

  salt = Base64.strict_decode64(salt_b64)
  expected = Base64.strict_decode64(digest_b64)
  actual = OpenSSL::PKCS5.pbkdf2_hmac(
    password.to_s,
    salt,
    iterations.to_i,
    expected.bytesize,
    OpenSSL::Digest::SHA256.new
  )
  secure_compare(actual, expected)
rescue StandardError
  false
end

DUMMY_PASSWORD_HASH = hash_password(SecureRandom.hex(16))

def session_secret
  @session_secret ||= begin
    if File.exist?(SESSION_SECRET_FILE)
      File.read(SESSION_SECRET_FILE, encoding: Encoding::UTF_8).strip
    else
      secret = SecureRandom.hex(48)
      atomic_write(SESSION_SECRET_FILE, secret + "\n")
      FileUtils.chmod(0o600, SESSION_SECRET_FILE) rescue nil
      secret
    end
  end
end

def b64url_encode(value)
  Base64.urlsafe_encode64(value, padding: false)
end

def b64url_decode(value)
  padded = value.to_s.tr("-_", "+/")
  padded += "=" * ((4 - padded.length % 4) % 4)
  Base64.strict_decode64(padded)
end

def make_session_token(user)
  payload = {
    "u" => user["id"],
    "v" => user["tokenVersion"].to_i,
    "exp" => Time.now.to_i + SESSION_TTL
  }
  encoded = b64url_encode(JSON.generate(payload))
  signature = OpenSSL::HMAC.digest("SHA256", session_secret, encoded)
  "#{encoded}.#{b64url_encode(signature)}"
end

def verify_session_token(token)
  encoded, signature = token.to_s.split(".", 2)
  return nil unless encoded && signature

  expected = OpenSSL::HMAC.digest("SHA256", session_secret, encoded)
  return nil unless secure_compare(b64url_decode(signature), expected)

  payload = JSON.parse(b64url_decode(encoded))
  return nil unless payload["exp"].to_i > Time.now.to_i
  payload
rescue StandardError
  nil
end

def current_user(req)
  cookie = req.cookies.find { |item| item.name == COOKIE_NAME }
  return nil unless cookie

  payload = verify_session_token(cookie.value)
  return nil unless payload

  user = find_user(load_users, payload["u"])
  return nil unless user
  return nil unless user["tokenVersion"].to_i == payload["v"].to_i

  user
rescue StandardError
  nil
end

def set_session_cookie(req, res, token)
  secure = req["x-forwarded-proto"].to_s == "https" ? "; Secure" : ""
  res["Set-Cookie"] = "#{COOKIE_NAME}=#{token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=#{SESSION_TTL}#{secure}"
end

def clear_session_cookie(res)
  res["Set-Cookie"] = "#{COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT"
end

def require_user!(req)
  user = current_user(req)
  raise ApiError.new(401, "Please sign in again.") unless user
  user
end

def require_owner!(req)
  user = require_user!(req)
  raise ApiError.new(403, "Only the owner can manage people.") unless user["role"] == "owner"
  user
end

def validate_name!(name)
  clean = name.to_s.strip
  if clean.length < 2 || clean.length > 60
    raise ApiError.new(422, "Names need to be between 2 and 60 characters.")
  end
  clean
end

def validate_username!(username)
  clean = username.to_s.strip.downcase
  unless clean.match?(/\A[a-z0-9][a-z0-9._-]{2,31}\z/)
    raise ApiError.new(422, "Usernames need 3–32 lowercase letters, numbers, dots, dashes or underscores.")
  end
  clean
end

def validate_password!(password)
  value = password.to_s
  if value.length < 10
    raise ApiError.new(422, "Passwords need at least 10 characters.")
  end
  raise ApiError.new(422, "That password is too long.") if value.length > 200
  value
end

def login_allowed?(ip)
  LOGIN_LOCK.synchronize do
    entry = LOGIN_ATTEMPTS[ip]
    now = Time.now.to_i
    if entry.nil? || now > entry[:reset_at]
      LOGIN_ATTEMPTS[ip] = { count: 0, reset_at: now + 900 }
      true
    else
      entry[:count] < 10
    end
  end
end

def record_login_failure(ip)
  LOGIN_LOCK.synchronize do
    entry = LOGIN_ATTEMPTS[ip] ||= { count: 0, reset_at: Time.now.to_i + 900 }
    entry[:count] += 1
  end
end

def clear_login_failures(ip)
  LOGIN_LOCK.synchronize { LOGIN_ATTEMPTS.delete(ip) }
end

# --------------------------------------------------------------------------- #
# Images
# --------------------------------------------------------------------------- #

def detect_image(data)
  return ["jpg", "image/jpeg"] if data.byteslice(0, 3) == IMAGE_MAGIC["jpg"]
  return ["png", "image/png"] if data.byteslice(0, 8) == IMAGE_MAGIC["png"]
  return ["gif", "image/gif"] if data.start_with?("GIF87a", "GIF89a")
  if data.byteslice(0, 4) == "RIFF" && data.byteslice(8, 4) == "WEBP"
    return ["webp", "image/webp"]
  end
  nil
end

def sanitize_upload_name(name)
  base = File.basename(name.to_s)
  base = base.sub(/\.[^.]*\z/, "")
  base = base.gsub(/[^A-Za-z0-9._-]+/, "-").gsub(/\A[-.]+|[-.]+\z/, "")
  base = base[0, 48]
  base = "image" if base.empty?
  base
end

def save_upload(req)
  length = req["content-length"].to_i
  raise ApiError.new(413, "Images need to be 10 MB or smaller.") if length > MAX_UPLOAD_BYTES

  data = req.body.to_s
  raise ApiError.new(400, "No image was received.") if data.empty?
  raise ApiError.new(413, "Images need to be 10 MB or smaller.") if data.bytesize > MAX_UPLOAD_BYTES

  detected = detect_image(data)
  raise ApiError.new(415, "Upload a JPEG, PNG, WebP or GIF image.") unless detected

  extension, content_type = detected
  base = sanitize_upload_name(req.query["name"])
  filename = "#{Time.now.utc.strftime('%Y%m%d-%H%M%S')}-#{SecureRandom.hex(3)}-#{base}.#{extension}"
  path = File.join(UPLOADS_DIR, filename)
  File.binwrite(path, data)
  FileUtils.chmod(0o644, path) rescue nil
  {
    "path" => "assets/uploads/#{filename}",
    "url" => "/assets/uploads/#{filename}",
    "name" => filename,
    "size" => data.bytesize,
    "contentType" => content_type
  }
end

def list_images
  files = Dir.glob(File.join(ASSETS_DIR, "img", "*")) + Dir.glob(File.join(UPLOADS_DIR, "*"))
  files
    .select { |file| File.file?(file) && IMAGE_EXTENSIONS.include?(File.extname(file).downcase) }
    .map do |file|
      relative =
        if file.start_with?(File.join(ASSETS_DIR, "img") + File::SEPARATOR)
          "assets/img/#{File.basename(file)}"
        else
          "assets/uploads/#{File.basename(file)}"
        end
      {
        "path" => relative,
        "url" => "/#{relative}",
        "name" => File.basename(file),
        "folder" => relative.split("/")[1],
        "size" => File.size(file),
        "modified" => File.mtime(file).utc.iso8601
      }
    end
    .sort_by { |image| image["modified"] }
    .reverse
end

# --------------------------------------------------------------------------- #
# Static files
# --------------------------------------------------------------------------- #

def serve_file(res, path, cache: false)
  return plain_response(res, 404, "Not found") unless File.file?(path)

  extension = File.extname(path).downcase
  res["Content-Type"] = MIME_TYPES[extension] || "application/octet-stream"
  res["Cache-Control"] = cache ? "public, max-age=3600" : "no-store"
  res.body = File.binread(path)
end

def serve_static(req, res)
  return plain_response(res, 405, "Method not allowed") unless %w[GET HEAD].include?(req.request_method)

  path = req.path
  case path
  when "/", "/index.html"
    return serve_file(res, File.join(ROOT, "index.html"))
  when "/admin", "/admin.html"
    return serve_file(res, File.join(ROOT, "admin.html"))
  when "/favicon.ico"
    return serve_file(res, File.join(ROOT, "favicon.ico"), cache: true) if File.file?(File.join(ROOT, "favicon.ico"))
    return plain_response(res, 404, "Not found")
  when "/robots.txt"
    return serve_file(res, File.join(ROOT, "robots.txt"))
  end

  # Uploads can live outside the application folder on hosts with a
  # persistent disk, so serve them explicitly before the generic assets path.
  if path.start_with?("/assets/uploads/")
    decoded = WEBrick::HTTPUtils.unescape(path)
    unless decoded.match?(%r{\A/assets/uploads/[a-zA-Z0-9][a-zA-Z0-9._-]*\z})
      return plain_response(res, 404, "Not found")
    end
    full = File.join(UPLOADS_DIR, File.basename(decoded))
    return plain_response(res, 404, "Not found") unless File.file?(full)
    return plain_response(res, 404, "Not found") unless IMAGE_EXTENSIONS.include?(File.extname(full).downcase)
    return serve_file(res, full, cache: true)
  end

  unless path.start_with?("/assets/")
    return plain_response(res, 404, "Not found")
  end

  decoded = WEBrick::HTTPUtils.unescape(path)
  relative = decoded.sub(%r{\A/}, "")
  full = File.expand_path(File.join(ROOT, relative))
  assets_prefix = "#{ASSETS_DIR}#{File::SEPARATOR}"
  return plain_response(res, 404, "Not found") unless full.start_with?(assets_prefix)
  return plain_response(res, 404, "Not found") unless File.file?(full)

  extension = File.extname(full).downcase
  return plain_response(res, 404, "Not found") unless STATIC_EXTENSIONS.include?(extension)

  image = IMAGE_EXTENSIONS.include?(extension)
  serve_file(res, full, cache: image)
end

# --------------------------------------------------------------------------- #
# API
# --------------------------------------------------------------------------- #

def api_status(req, res)
  user = current_user(req)
  users = load_users
  json_response(res, 200, {
    "setupRequired" => users.empty?,
    "registrationOpen" => users.length < MAX_USERS,
    "registrationCodeRequired" => signup_code_required?,
    "userCount" => users.length,
    "maxUsers" => MAX_USERS,
    "user" => user ? public_user(user) : nil
  })
end

def api_register(req, res)
  body = read_json_body(req)
  unless valid_signup_code?(body["code"])
    raise ApiError.new(403, "That studio code isn’t right.")
  end

  name = validate_name!(body["name"])
  username = validate_username!(body["username"])
  password = validate_password!(body["password"])

  user, registration_left = USERS_LOCK.synchronize do
    users = load_users
    raise ApiError.new(403, "All three editor seats are taken.") if users.length >= MAX_USERS
    if users.any? { |item| item["username"].to_s.downcase == username }
      raise ApiError.new(422, "That username is already in use.")
    end

    record = {
      "id" => "usr_#{SecureRandom.hex(8)}",
      "name" => name,
      "username" => username,
      "role" => users.empty? ? "owner" : "editor",
      "passwordHash" => hash_password(password),
      "tokenVersion" => 1,
      "createdAt" => now_iso,
      "lastLoginAt" => now_iso
    }
    users << record
    save_users(users)
    [record, users.length < MAX_USERS]
  end

  set_session_cookie(req, res, make_session_token(user))
  json_response(res, 201, {
    "user" => public_user(user),
    "registrationOpen" => registration_left
  })
end

def api_login(req, res)
  body = read_json_body(req)
  username = body["username"].to_s.strip.downcase
  password = body["password"].to_s
  ip = client_ip(req)

  unless login_allowed?(ip)
    raise ApiError.new(429, "Too many attempts. Try again in a few minutes.")
  end

  user = find_user_by_username(username)
  valid = user ? verify_password(password, user["passwordHash"]) : verify_password(password, DUMMY_PASSWORD_HASH)

  unless valid
    record_login_failure(ip)
    raise ApiError.new(401, "That username and password don’t match.")
  end

  clear_login_failures(ip)
  USERS_LOCK.synchronize do
    users = load_users
    stored = find_user(users, user["id"])
    if stored
      stored["lastLoginAt"] = now_iso
      save_users(users)
      user = stored
    end
  end

  set_session_cookie(req, res, make_session_token(user))
  json_response(res, 200, { "user" => public_user(user) })
end

def api_logout(_req, res)
  clear_session_cookie(res)
  json_response(res, 200, { "ok" => true })
end

def api_content_get(req, res)
  require_user!(req)
  json_response(res, 200, { "content" => load_content })
end

def api_content_put(req, res)
  user = require_user!(req)
  body = read_json_body(req)
  content = body["content"]
  base_version = body["baseVersion"]
  note = body["note"].to_s
  raise ApiError.new(400, "Missing content.") unless content.is_a?(Hash)

  result = commit_content(content, user, note, base_version)
  json_response(res, 200, result)
end

def api_users_get(req, res)
  user = require_user!(req)
  users = load_users.map { |record| public_user(record) }
  json_response(res, 200, {
    "users" => users,
    "maxUsers" => MAX_USERS,
    "registrationOpen" => users.length < MAX_USERS,
    "registrationCodeRequired" => signup_code_required?,
    "canManage" => user["role"] == "owner"
  })
end

def api_users_post(req, res)
  require_owner!(req)
  body = read_json_body(req)
  name = validate_name!(body["name"])
  username = validate_username!(body["username"])
  password = validate_password!(body["password"])

  record = USERS_LOCK.synchronize do
    users = load_users
    raise ApiError.new(422, "This site is limited to three accounts.") if users.length >= MAX_USERS
    if users.any? { |item| item["username"].to_s.downcase == username }
      raise ApiError.new(422, "That username is already in use.")
    end

    new_user = {
      "id" => "usr_#{SecureRandom.hex(8)}",
      "name" => name,
      "username" => username,
      "role" => "editor",
      "passwordHash" => hash_password(password),
      "tokenVersion" => 1,
      "createdAt" => now_iso,
      "lastLoginAt" => nil
    }
    users << new_user
    save_users(users)
    new_user
  end

  json_response(res, 201, { "user" => public_user(record) })
end

def api_user_patch(req, res, id)
  user = require_user!(req)
  body = read_json_body(req)

  target = USERS_LOCK.synchronize do
    users = load_users
    record = find_user(users, id)
    raise ApiError.new(404, "That person no longer exists.") unless record
    unless user["role"] == "owner" || record["id"] == user["id"]
      raise ApiError.new(403, "You can only edit your own account.")
    end
    if record["role"] == "owner" && record["id"] != user["id"]
      raise ApiError.new(403, "The owner account can’t be edited here.")
    end

    record["name"] = validate_name!(body["name"]) if body.key?("name")
    if body.key?("password") && !body["password"].to_s.empty?
      record["passwordHash"] = hash_password(validate_password!(body["password"]))
      record["tokenVersion"] = record["tokenVersion"].to_i + 1
    end
    save_users(users)
    record
  end

  if target["id"] == user["id"] && body.key?("password") && !body["password"].to_s.empty?
    set_session_cookie(req, res, make_session_token(target))
  end
  json_response(res, 200, { "user" => public_user(target) })
end

def api_user_delete(req, res, id)
  user = require_owner!(req)
  USERS_LOCK.synchronize do
    users = load_users
    target = find_user(users, id)
    raise ApiError.new(404, "That person no longer exists.") unless target
    raise ApiError.new(422, "You can’t remove your own account.") if target["id"] == user["id"]
    raise ApiError.new(422, "The owner account can’t be removed.") if target["role"] == "owner"

    users.delete(target)
    save_users(users)
  end
  json_response(res, 200, { "removed" => true })
end

def api_password(req, res)
  user = require_user!(req)
  body = read_json_body(req)
  current = body["currentPassword"].to_s
  password = validate_password!(body["newPassword"])

  target = USERS_LOCK.synchronize do
    users = load_users
    record = find_user(users, user["id"])
    raise ApiError.new(401, "Please sign in again.") unless record
    unless verify_password(current, record["passwordHash"])
      raise ApiError.new(422, "Your current password is incorrect.")
    end

    record["passwordHash"] = hash_password(password)
    record["tokenVersion"] = record["tokenVersion"].to_i + 1
    save_users(users)
    record
  end

  set_session_cookie(req, res, make_session_token(target))
  json_response(res, 200, { "user" => public_user(target) })
end

def api_revisions_get(req, res)
  require_user!(req)
  json_response(res, 200, { "revisions" => load_revision_index })
end

def api_revision_get(req, res, id)
  require_user!(req)
  revision = read_revision(id)
  json_response(res, 200, {
    "revision" => revision["meta"],
    "content" => revision["content"]
  })
end

def api_revision_restore(req, res, id)
  user = require_user!(req)
  revision = read_revision(id)
  current = load_content
  note = "Restored version #{revision.dig('meta', 'version')}"
  result = commit_content(revision["content"], user, note, current["version"])
  json_response(res, 200, result)
end

def api_images_get(req, res)
  require_user!(req)
  json_response(res, 200, { "images" => list_images })
end

def api_upload_post(req, res)
  require_user!(req)
  image = save_upload(req)
  json_response(res, 201, image)
end

# --------------------------------------------------------------------------- #
# Router
# --------------------------------------------------------------------------- #

def handle(req, res)
  add_security_headers(res)
  method = req.request_method
  path = req.path

  if %w[POST PUT PATCH DELETE].include?(method) && path.start_with?("/api/")
    verify_csrf!(req)
  end

  case
  when method == "GET" && path == "/health"
    json_response(res, 200, { "ok" => true })
  when method == "GET" && path == "/api/status"
    api_status(req, res)
  when method == "POST" && (path == "/api/register" || path == "/api/setup")
    api_register(req, res)
  when method == "POST" && path == "/api/login"
    api_login(req, res)
  when method == "POST" && path == "/api/logout"
    api_logout(req, res)
  when method == "GET" && path == "/api/content"
    api_content_get(req, res)
  when method == "PUT" && path == "/api/content"
    api_content_put(req, res)
  when method == "GET" && path == "/api/users"
    api_users_get(req, res)
  when method == "POST" && path == "/api/users"
    api_users_post(req, res)
  when method == "PATCH" && path =~ %r{\A/api/users/([a-zA-Z0-9_-]+)\z}
    api_user_patch(req, res, Regexp.last_match(1))
  when method == "DELETE" && path =~ %r{\A/api/users/([a-zA-Z0-9_-]+)\z}
    api_user_delete(req, res, Regexp.last_match(1))
  when method == "POST" && path == "/api/password"
    api_password(req, res)
  when method == "GET" && path == "/api/revisions"
    api_revisions_get(req, res)
  when method == "GET" && path =~ %r{\A/api/revisions/([a-zA-Z0-9-]+)\z}
    api_revision_get(req, res, Regexp.last_match(1))
  when method == "POST" && path =~ %r{\A/api/revisions/([a-zA-Z0-9-]+)/restore\z}
    api_revision_restore(req, res, Regexp.last_match(1))
  when method == "GET" && path == "/api/images"
    api_images_get(req, res)
  when method == "POST" && path == "/api/upload"
    api_upload_post(req, res)
  when path.start_with?("/api/")
    json_response(res, 404, { "error" => "Not found." })
  else
    serve_static(req, res)
  end
rescue ApiError => error
  if path.start_with?("/api/")
    json_response(res, error.status, { "error" => error.message })
  else
    plain_response(res, error.status, error.message)
  end
rescue StandardError => error
  warn "[alpenglow] #{error.class}: #{error.message}"
  warn error.backtrace.first(8).join("\n")
  if path.start_with?("/api/")
    json_response(res, 500, { "error" => "Something went wrong on the server." })
  else
    plain_response(res, 500, "Something went wrong on the server.")
  end
end

# --------------------------------------------------------------------------- #
# Boot
# --------------------------------------------------------------------------- #

ensure_directories
initial_content = load_content
validate_content!(initial_content)
write_content_js(initial_content)

logger = WEBrick::Log.new($stdout, WEBrick::Log::INFO)
server = WEBrick::HTTPServer.new(
  Port: PORT,
  BindAddress: BIND,
  Logger: logger,
  AccessLog: [],
  DoNotReverseLookup: true
)

server.mount_proc("/") do |req, res|
  started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  handle(req, res)
  elapsed = ((Process.clock_gettime(Process::CLOCK_MONOTONIC) - started) * 1000).round
  logger.info("#{req.request_method} #{req.path} -> #{res.status} (#{elapsed}ms)")
end

trap("INT") { server.shutdown }
trap("TERM") { server.shutdown }

puts ""
puts "  Alpenglow Studio"
puts "  Public site   http://#{BIND}:#{PORT}/"
puts "  Editor        http://#{BIND}:#{PORT}/admin"
puts ""
puts "  First visit: claim an editor seat. The studio holds three people."
puts "  New accounts: #{signup_code_required? ? 'studio code required' : 'open until all three seats are taken'}."
puts "  Press Ctrl+C to stop."
puts ""

server.start
