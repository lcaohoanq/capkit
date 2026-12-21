export const stamp = (us) => {
  const ms = Math.round(us / 1000);
  return (
    Math.floor(ms / 60000) +
    ":" +
    String(Math.floor(ms / 1000) % 60).padStart(2, "0") +
    "." +
    String(ms % 1000).padStart(3, "0")
  );
};
export function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export async function duration(file) {
  const v = document.createElement("video");
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => fail(), 20000);
      function fail() {
        clearTimeout(timeout);
        reject(
          Error("Cannot read video duration. Try a different local video."),
        );
      }
      function ready() {
        if (v.videoWidth && Number.isFinite(v.duration) && v.duration > 0) {
          clearTimeout(timeout);
          resolve(Math.round(v.duration * 1e6));
        }
      }
      v.onerror = fail;
      v.ondurationchange = ready;
      v.onloadedmetadata = () => {
        ready();
        if (!Number.isFinite(v.duration)) v.currentTime = 1e9;
      };
      v.src = url;
    });
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  }
}
