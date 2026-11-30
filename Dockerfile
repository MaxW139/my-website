FROM ruby:3.3-alpine

# WEBrick became a bundled gem after Ruby 2.x. Pinning it keeps the server
# behaviour identical to the local copy.
RUN gem install webrick -v 1.9.1 --no-document

WORKDIR /app

COPY . .

RUN mkdir -p /data/uploads /app/assets/uploads

ENV BIND=0.0.0.0 \
    PORT=8080 \
    ALPENGLOW_DATA_DIR=/data \
    ALPENGLOW_UPLOADS_DIR=/data/uploads

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health" >/dev/null || exit 1

CMD ["ruby", "server.rb"]
