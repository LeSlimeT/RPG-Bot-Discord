FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# prisma/ first: the postinstall step generates the client from the schema.
COPY package*.json ./
COPY prisma ./prisma
RUN npm install --no-audit --no-fund
COPY src ./src
COPY scripts/start.sh ./scripts/start.sh
ENV NODE_ENV=production
# Applies the migrations (or creates the tables when there is no prisma/migrations folder), registers the slash commands, starts the bot.
CMD ["sh", "scripts/start.sh"]
