# Portable renderer: software WebGL, no GPU needed. Playwright's image carries Chromium's system libraries.
FROM mcr.microsoft.com/playwright:v1.66.1-noble
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run setup:voices
ENV RENDER_GL=software
CMD ["npm", "run", "render", "--", "--episode", "episodes/cafe-01.json", "--preset", "final"]
