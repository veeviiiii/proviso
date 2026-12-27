/** Shrinks a photo in the browser so it uploads quickly. Returns a JPEG data URL. */
export async function shrinkPhoto(file: File, maxSide = 1600): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("We couldn't read that photo. Please use a JPG, PNG or WebP image.");
  });
  const photo = draw(bitmap, bitmap.width, bitmap.height, maxSide);
  bitmap.close();
  return photo;
}

/** The picture the camera shows right now, as a JPEG data URL. */
export const shrinkVideoFrame = (video: HTMLVideoElement) => draw(video, video.videoWidth, video.videoHeight, 1600);

function draw(source: CanvasImageSource, width: number, height: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** Browser-side helper: calls our own API and throws the plain-words error it returns. */
export async function send<T>(url: string, body?: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  } catch {
    throw new Error("Can't reach the app. Please check your connection.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.error ?? "Something went wrong. Please try again."), { status: res.status });
  return data as T;
}
