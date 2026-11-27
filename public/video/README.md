# Save-the-date video goes here

1. Copy your film into this folder, e.g. `public/video/save-the-date.mp4`
2. Open `src/config.js` and set:

```js
export const VIDEO = {
  src: 'video/save-the-date.mp4',
  webmSrc: '',              // optional
  poster: 'video/poster.jpg' // optional still shown while loading
};
```

Until `src` is set, guests see a cinematic film-leader countdown and a
"premiering soon" title card instead of a video.

Tips for WhatsApp / mobile guests
- H.264 MP4, AAC audio, 1080p or 720p, under ~40 MB.
- Enable "fast start" so it begins streaming immediately:
  `ffmpeg -i input.mov -c:v libx264 -crf 22 -preset slow -c:a aac -b:a 160k -movflags +faststart save-the-date.mp4`
- Vertical (9:16) and landscape (16:9) both work — the screen adapts to the video's aspect ratio.
