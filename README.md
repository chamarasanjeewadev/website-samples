# GritTech website samples

Sample website designs by [GritTech](https://grittech.lk). They are proposals, not the official sites of the businesses named in them, and every page says so.

Plain HTML, CSS and JavaScript with no build step. Serve the folder with any static server:

    python3 -m http.server

- `shared/gem.js` holds the gem geometry, the WebGL light tracing, the cutting animation and the light a stone throws.
- `shared/motion.js` holds the scroll-linked motion. It steps aside for visitors who ask for reduced motion.
- `shared/sample.*` holds the sample strip and the message preview. Message buttons never send anything.
- Fonts are self-hosted and licensed under the SIL Open Font License.
