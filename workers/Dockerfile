# ProofGrid Book Studio — Background Video Worker Dockerfile (Render)
# On Render: leave Root Directory blank (repo root ".") and set Dockerfile Path to "workers/Dockerfile".

FROM node:22-bookworm-slim

# Install system FFmpeg and DejaVu/Liberation fonts for crisp SVG -> PNG slide text rendering
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install only the runtime dependencies required by video-worker.mjs
RUN npm init -y \
  && npm install --omit=dev sharp msedge-tts \
  && npm cache clean --force

COPY workers/video-worker.mjs ./video-worker.mjs

ENV NODE_ENV=production
ENV FFMPEG_PATH=/usr/bin/ffmpeg
ENV PORT=4100

EXPOSE 4100

CMD ["node", "video-worker.mjs", "--serve"]
