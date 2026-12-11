/**
 * FFmpeg.wasm worker adapted from @ffmpeg/ffmpeg 0.12.15 (MIT).
 *
 * This is a self-contained classic worker so `importScripts` can load the UMD
 * FFmpeg core from the same origin. The upstream module worker relies on a
 * dynamic `import()` for the core, which Turbopack cannot bundle.
 */
const MessageType = {
  LOAD: "LOAD",
  EXEC: "EXEC",
  WRITE_FILE: "WRITE_FILE",
  READ_FILE: "READ_FILE",
  DELETE_FILE: "DELETE_FILE",
  ERROR: "ERROR",
  LOG: "LOG",
  PROGRESS: "PROGRESS",
};

const DEFAULT_CORE_URL = "/ffmpeg/ffmpeg-core.js";
let ffmpeg;

const load = async ({
  coreURL: requestedCoreURL,
  wasmURL: requestedWasmURL,
  workerURL: requestedWorkerURL,
}) => {
  const first = !ffmpeg;
  const coreURL = requestedCoreURL || DEFAULT_CORE_URL;

  importScripts(coreURL);

  const wasmURL = requestedWasmURL || coreURL.replace(/\.js$/g, ".wasm");
  const workerURL = requestedWorkerURL || coreURL.replace(/\.js$/g, ".worker.js");

  ffmpeg = await self.createFFmpegCore({
    mainScriptUrlOrBlob: `${coreURL}#${btoa(JSON.stringify({ wasmURL, workerURL }))}`,
  });

  ffmpeg.setLogger((data) => self.postMessage({ type: MessageType.LOG, data }));

  const nativeExec = ffmpeg._ffmpeg;
  if (typeof nativeExec === "function") {
    ffmpeg._ffmpeg = (...args) => {
      try {
        return nativeExec.apply(ffmpeg, args);
      } catch (error) {
        self.postMessage({
          type: MessageType.LOG,
          data: {
            type: "stderr",
            message: `[ffmpeg.worker] original error: ${error && error.stack ? error.stack : String(error)}`,
          },
        });
        throw error;
      }
    };
  }
  ffmpeg.setProgress((data) =>
    self.postMessage({ type: MessageType.PROGRESS, data }),
  );

  return first;
};

const exec = ({ args, timeout = -1 }) => {
  ffmpeg.setTimeout(timeout);
  ffmpeg.exec(...args);
  const result = ffmpeg.ret;
  ffmpeg.reset();
  return result;
};

const writeFile = ({ path, data }) => {
  ffmpeg.FS.writeFile(path, data);
  return true;
};

const readFile = ({ path, encoding }) =>
  ffmpeg.FS.readFile(path, { encoding });

const deleteFile = ({ path }) => {
  ffmpeg.FS.unlink(path);
  return true;
};

self.onmessage = async ({ data: { id, type, data } }) => {
  const transfer = [];
  let result;

  try {
    if (type !== MessageType.LOAD && !ffmpeg) {
      throw new Error("FFmpeg is not loaded. Call load() first.");
    }

    switch (type) {
      case MessageType.LOAD:
        result = await load(data);
        break;
      case MessageType.EXEC:
        result = exec(data);
        break;
      case MessageType.WRITE_FILE:
        result = writeFile(data);
        break;
      case MessageType.READ_FILE:
        result = readFile(data);
        break;
      case MessageType.DELETE_FILE:
        result = deleteFile(data);
        break;
      default:
        throw new Error(`Unknown message type: ${type}`);
    }
  } catch (error) {
    self.postMessage({
      id,
      type: MessageType.ERROR,
      data: error instanceof Error ? error.message : String(error),
    });
    return;
  }

  if (result instanceof Uint8Array) {
    transfer.push(result.buffer);
  }

  self.postMessage({ id, type, data: result }, transfer);
};
