# Switchboard local container image.
# Author: HAMAILI Ahmed-Imad
#
# The app has no runtime dependencies beyond Node. The container only runs the
# small static server that serves the files from public/.
FROM node:22-alpine

WORKDIR /app
COPY . .
EXPOSE 8080

CMD ["node", "server.js"]
