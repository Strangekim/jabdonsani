FROM node:22-alpine
WORKDIR /app
COPY studio/ .
RUN node --test test.mjs && node --check app.mjs && node --check worker.mjs
USER node
EXPOSE 3000
CMD ["node","server.mjs"]
