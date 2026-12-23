FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
WORKDIR /usr/share/nginx/html
RUN rm -f index.html 50x.html
# Seuls les fichiers du jeu entrent dans l'image, jamais docs/ ni tests/.
COPY index.html style.css app.js game.js words.js private-jokes.js sw.js manifest.webmanifest ./
COPY icons ./icons
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
