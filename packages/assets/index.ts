/// <reference types="vite/client" />

// Explicit imports keep the rest of the source gallery out of the extension.
import aurora from "./wallpapers/aurora.svg?url&no-inline";
import iridescent from "./wallpapers/iridescent-9.jpg?url&no-inline";
import sequoia from "./wallpapers/sequoia-blue-orange.jpg?url&no-inline";
import sonoma from "./wallpapers/sonoma-light.jpg?url&no-inline";
import tahoe from "./wallpapers/tahoe-dark.jpg?url&no-inline";

import auroraPreview from "./wallpaper-thumbnails/aurora.webp?url&no-inline";
import iridescentPreview from "./wallpaper-thumbnails/iridescent-9.webp?url&no-inline";
import sequoiaPreview from "./wallpaper-thumbnails/sequoia-blue-orange.webp?url&no-inline";
import sonomaPreview from "./wallpaper-thumbnails/sonoma-light.webp?url&no-inline";
import tahoePreview from "./wallpaper-thumbnails/tahoe-dark.webp?url&no-inline";

export const wallpapers = [
  { title: "Aurora", url: aurora, thumbnail: auroraPreview },
  { title: "Iridescent 9", url: iridescent, thumbnail: iridescentPreview },
  { title: "Sequoia Blue Orange", url: sequoia, thumbnail: sequoiaPreview },
  { title: "Sonoma Light", url: sonoma, thumbnail: sonomaPreview },
  { title: "Tahoe Dark", url: tahoe, thumbnail: tahoePreview },
];
