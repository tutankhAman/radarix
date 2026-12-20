import { analyze } from "../analyze";
import type { Packet } from "../types";

self.onmessage = async ({ data }: MessageEvent<Packet>) => {
  try {
    self.postMessage(await analyze(data, "", true));
  } catch {
    self.postMessage(null);
  }
};
