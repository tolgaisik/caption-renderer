/** Browser fetch client for the Caption Maker Renderer API. */

export type OutputFormat = "mov" | "webm";
export type RenderStatus =
	| "queued"
	| "processing"
	| "completed"
	| "failed"
	| "cancelled";
export type FontFamily =
	| "Inter"
	| "Roboto"
	| "Poppins"
	| "Montserrat"
	| "Oswald";
export type FontWeight = 400 | 500 | 600;
export type FrameRate = 30 | 60;

/** Request fields use camelCase here and are mapped to the API's snake_case. */
export interface RenderRequest {
	srtContent: string;
	audioDurationMs?: number;
	width?: 1920 | 1080;
	height?: 1080 | 1920;
	fps?: FrameRate;
	fontFamily?: FontFamily;
	fontWeight?: FontWeight;
	fontSize?: number;
	textColor?: string;
	activeTextColor?: string;
	activeBgColor?: string;
	bgPaddingX?: number;
	bgPaddingY?: number;
	bgBorderRadius?: number;
	positionX?: number;
	positionY?: number;
	wordsPerGroup?: number;
	outputFormat?: OutputFormat;
}

export interface RenderStats {
	width: number;
	height: number;
	fps: number;
	duration_seconds: number;
	total_frames: number;
	ass_generation_ms: number;
	font_preparation_ms: number;
	ffmpeg_render_ms: number;
	total_processing_ms: number;
	output_size_bytes: number;
	output_format: OutputFormat;
	encoder: string;
	ffmpeg_threads: number;
	transparency_verified: boolean;
}

export interface RenderOutput {
	filename: string;
	format: OutputFormat;
	mime_type: string;
	size_bytes: number;
	path: string;
}

export interface RenderJob {
	job_id: string;
	status: RenderStatus;
	progress: number;
	stage: string;
	created_at: string;
	started_at: string | null;
	completed_at: string | null;
	elapsed_seconds: number | null;
	eta_seconds: number | null;
	output: RenderOutput | null;
	stats: RenderStats | null;
	error: string | null;
}

export interface FontInfo {
	family: FontFamily;
	weights: FontWeight[];
}

export interface FontsResponse {
	fonts: FontInfo[];
}

export interface HealthResponse {
	status: "ok";
	ffmpeg: {
		available: boolean;
		version: string | null;
		libass: boolean;
		libvpx_vp9: boolean;
		prores_ks: boolean;
	};
	supported_output_formats: OutputFormat[];
}

export interface DownloadedRender {
	blob: Blob;
	filename: string;
	contentType: string;
}

export class RendererApiError extends Error {
	constructor(
		message: string,
		public readonly status: number,
		public readonly detail: unknown,
	) {
		super(message);
		this.name = "RendererApiError";
	}
}

function toApiRequest(request: RenderRequest): Record<string, unknown> {
	return {
		srt_content: request.srtContent,
		audio_duration_ms: request.audioDurationMs,
		width: request.width,
		height: request.height,
		fps: request.fps,
		font_family: request.fontFamily,
		font_weight: request.fontWeight,
		font_size: request.fontSize,
		text_color: request.textColor,
		active_text_color: request.activeTextColor,
		active_bg_color: request.activeBgColor,
		bg_padding_x: request.bgPaddingX,
		bg_padding_y: request.bgPaddingY,
		bg_border_radius: request.bgBorderRadius,
		position_x: request.positionX,
		position_y: request.positionY,
		words_per_group: request.wordsPerGroup,
		output_format: request.outputFormat,
	};
}

function filenameFromDisposition(disposition: string | null): string | null {
	if (!disposition) return null;
	const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
	if (encoded) {
		try {
			return decodeURIComponent(encoded.replace(/^"|"$/g, ""));
		} catch {
			return encoded;
		}
	}
	return disposition.match(/filename="?([^";]+)"?/i)?.[1] ?? null;
}

/** Create a typed browser client for a running renderer API. */
export function createCaptionRendererClient(baseUrl: string) {
	const base = baseUrl.trim().replace(/\/+$/, "");
	if (!base) {
		throw new TypeError("baseUrl must be a non-empty URL");
	}

	async function request<T>(path: string, init?: RequestInit): Promise<T> {
		const response = await fetch(`${base}${path}`, {
			...init,
			headers: {
				...(init?.body ? { "Content-Type": "application/json" } : {}),
				...init?.headers,
			},
		});

		if (!response.ok) {
			const text = await response.text();
			let detail: unknown = text;
			try {
				const body: unknown = JSON.parse(text);
				if (typeof body === "object" && body !== null && "detail" in body) {
					detail = (body as { detail: unknown }).detail;
				} else {
					detail = body;
				}
			} catch {
				// Keep the response text as the error detail when it is not JSON.
			}

			const message =
				typeof detail === "string" ? detail : JSON.stringify(detail);
			throw new RendererApiError(
				message || response.statusText || "Renderer API request failed",
				response.status,
				detail,
			);
		}

		if (response.status === 204) {
			return undefined as T;
		}
		return (await response.json()) as T;
	}

	return {
		/** Check service health and required FFmpeg capabilities. */
		health: () => request<HealthResponse>("/health"),

		/** List bundled font families and weights. */
		fonts: () => request<FontsResponse>("/fonts"),

		/** Enqueue a render. The server defaults to ProRes 4444 MOV. */
		createRender: (renderRequest: RenderRequest) =>
			request<RenderJob>("/render", {
				method: "POST",
				body: JSON.stringify(toApiRequest(renderRequest)),
			}),

		/** Get the latest job status and progress. */
		getRender: (jobId: string) =>
			request<RenderJob>(`/render/${encodeURIComponent(jobId)}`),

		/** Download a completed video as a Blob with its server filename. */
		async downloadRender(jobId: string): Promise<DownloadedRender> {
			const response = await fetch(
				`${base}/render/${encodeURIComponent(jobId)}/download`,
			);
			if (!response.ok) {
				const text = await response.text();
				let detail: unknown = text;
				try {
					const body: unknown = JSON.parse(text);
					if (typeof body === "object" && body !== null && "detail" in body) {
						detail = (body as { detail: unknown }).detail;
					} else {
						detail = body;
					}
				} catch {
					// Keep the response text as the error detail when it is not JSON.
				}
				const message =
					typeof detail === "string" ? detail : JSON.stringify(detail);
				throw new RendererApiError(
					message || response.statusText || "Renderer API request failed",
					response.status,
					detail,
				);
			}

			return {
				blob: await response.blob(),
				filename:
					filenameFromDisposition(
						response.headers.get("content-disposition"),
					) ??
					`caption-render.${response.headers.get("content-type")?.includes("quicktime") ? "mov" : "webm"}`,
				contentType:
					response.headers.get("content-type") ?? "application/octet-stream",
			};
		},

		/** Cancel a queued/processing job or delete a completed job and its file. */
		deleteRender: (jobId: string) =>
			request<void>(`/render/${encodeURIComponent(jobId)}`, {
				method: "DELETE",
			}),
	};
}
