FROM nginx:1.27-alpine

# Replace default nginx site config with QuantLens reverse-proxy config
RUN rm -f /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy static dashboard assets
COPY index.html styles.css app.js sampleData.js demoDatasets.js localEngine.js /usr/share/nginx/html/

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
