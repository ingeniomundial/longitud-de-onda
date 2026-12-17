# Longitud de onda

Juego de fiesta para un móvil que se pasa. Un espectro entre dos extremos, una pista y una aguja.

- Un equipo hace de psíquico: ve la banda escondida en el espectro y escribe una pista.
- El resto ve el espectro y la pista, pero no la banda, y coloca la aguja.
- Puntos: 4 en el centro, 3 en el medio, 2 en el borde, 0 fuera.
- Gana el primero que llega a los puntos elegidos.

Sin dependencias ni build: son cuatro archivos estáticos (`index.html`, `styles.css`, `app.js`, `spectra.js`) que se sirven tal cual desde GitHub Pages.

Para jugar en local, sirve la carpeta con cualquier servidor estático:

```
python3 -m http.server 8000
```
