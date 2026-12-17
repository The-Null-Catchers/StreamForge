/**
 * Turns API error bodies into sentences for the dashboard. The API keeps its
 * machine-readable codes (the SDK and integrations rely on them); most of them
 * also use the code as the message, so the UI must never show `message` as is.
 */
export const ERROR_MESSAGES: Record<string, string> = {
  ACTIVE_VERSION_CANNOT_BE_DELETED:
    "The active version cannot be deleted. Make another version active first.",
  AI_GENERATION_ALREADY_RUNNING:
    "An AI generation is already running for this video.",
  AI_GENERATION_NOT_FOUND: "That AI generation no longer exists.",
  AI_GENERATION_NOT_READY: "The AI generation has not finished yet.",
  AI_NOT_CONFIGURED: "AI features are not configured on this server.",
  ALREADY_OWNER: "That member already owns the workspace.",
  AUTH_REQUIRED: "Sign in to continue.",
  CHECKSUM_MISMATCH:
    "The uploaded file does not match its checksum. Upload it again.",
  DELIVERY_NOT_FOUND: "That webhook delivery no longer exists.",
  DIRECT_UPLOAD_REQUIRED: "This upload must be sent directly to storage.",
  DUPLICATE_CHAPTER_TIME: "Another chapter already starts at that time.",
  DUPLICATE_PLAYLIST_VIDEO: "That video is already in the playlist.",
  EMAIL_NOT_VERIFIED:
    "Verify your email address before signing in. Use the link we sent you, or resend it.",
  EMAIL_UNAVAILABLE:
    "That email address cannot be used. Sign in, or use another address.",
  EMBED_ORIGIN_MISMATCH: "This embed is not allowed on this site.",
  EMBED_ORIGIN_NOT_ALLOWED:
    "This site is not on the video's list of allowed embed origins.",
  EMPTY_UPLOAD_CHUNK:
    "An empty piece of the file was sent. Try the upload again.",
  FORBIDDEN: "Your role in this workspace does not allow that.",
  INTERNAL_ERROR: "Something went wrong on the server. Try again in a moment.",
  INVALID_CREDENTIALS: "The email address or password is incorrect.",
  INVALID_EMBED_ORIGIN: "Enter an origin such as https://example.com.",
  INVALID_EMBED_TOKEN: "This embed link is invalid or has expired.",
  INVALID_INVITE: "This invitation is invalid or has already been used.",
  INVALID_KEY: "That API key is invalid or has been revoked.",
  INVALID_LIVE_TOKEN: "That stream key is invalid.",
  INVALID_MEDIA_PATH: "That media path is invalid.",
  INVALID_PART: "That part of the upload is invalid. Try the upload again.",
  INVALID_PART_SIZE:
    "A part of the upload has the wrong size. Try the upload again.",
  INVALID_PLAYBACK_TOKEN: "This playback link is invalid or has expired.",
  INVALID_REFRESH_TOKEN: "Your session expired. Sign in again.",
  INVALID_SESSION: "Your session expired. Sign in again.",
  INVALID_SUBTITLE: "That subtitle file could not be read. Use WebVTT or SRT.",
  INVALID_TOKEN: "This link is invalid or has expired.",
  INVALID_UPLOAD_SIZE:
    "The file size does not match what was announced. Try the upload again.",
  INVITE_EMAIL_FAILED:
    "The invitation was created, but the email could not be sent.",
  INVITE_NOT_FOUND: "That invitation no longer exists.",
  KEY_NOT_FOUND: "That API key no longer exists.",
  LIVE_CONCURRENCY_QUOTA_EXCEEDED:
    "The workspace already has the maximum number of live streams running.",
  LIVE_MONTHLY_QUOTA_EXCEEDED:
    "The workspace has used its live streaming time for this month.",
  LIVE_SESSION_NOT_ENDED: "The live session has not ended yet.",
  LIVE_SESSION_NOT_FOUND: "That live session no longer exists.",
  LIVE_STREAM_NOT_FOUND: "That live stream no longer exists.",
  MEMBER_NOT_FOUND: "That member is no longer in the workspace.",
  MONTHLY_UPLOAD_QUOTA_EXCEEDED:
    "The workspace has reached its upload limit for this month.",
  MULTIPART_PARTS_INCOMPLETE:
    "Some parts of the upload are missing. Resume the upload to send them.",
  OWNER_CHANGED:
    "The workspace owner changed in the meantime. Reload and try again.",
  OWNER_TRANSFER_TARGET_REQUIRED: "Choose who should own the workspace.",
  PART_CONFLICT:
    "That part was already uploaded with different content. Start the upload again.",
  PLAYBACK_SCOPE_MISMATCH: "This playback link is for a different video.",
  PLAYBACK_SESSION_UNAVAILABLE:
    "Playback is not available right now. Reload the page.",
  PLAYLIST_NOT_FOUND: "That playlist no longer exists.",
  PLAYLIST_VIDEO_INVALID: "That video cannot be added to this playlist.",
  POSTER_TIME_OUT_OF_RANGE: "Choose a poster time within the video's length.",
  REQUEST_FAILED: "The request failed. Try again.",
  REVIEW_COMMENT_NOT_FOUND: "That comment no longer exists.",
  REVIEW_PARENT_INVALID: "You can only reply to an existing comment.",
  REVIEW_PARENT_VERSION_MISMATCH:
    "Replies must be on the same version as the comment.",
  REVIEW_VERSION_INVALID: "That version cannot be reviewed.",
  STORAGE_QUOTA_EXCEEDED: "The workspace has used all of its storage.",
  SUBTITLE_NOT_FOUND: "That subtitle track no longer exists.",
  TRANSCODING_PROFILE_LOCKED:
    "The transcoding profile cannot change after processing starts.",
  TRANSCRIPTION_ALREADY_RUNNING:
    "A transcription is already running for this video.",
  TRANSCRIPTION_NOT_CONFIGURED:
    "Transcription is not configured on this server.",
  TRANSCRIPTION_NOT_FOUND: "That transcription no longer exists.",
  TRANSCRIPT_REQUIRED: "Create a transcript first.",
  TUS_UPLOAD_REQUIRED: "This upload must use the resumable (tus) path.",
  TUS_VERSION_UNSUPPORTED: "This resumable upload client is not supported.",
  UPLOAD_CLOSED: "This upload is already closed.",
  UPLOAD_INCOMPLETE: "The upload has not finished yet.",
  UPLOAD_NOT_FOUND: "That upload no longer exists. Start it again.",
  UPLOAD_OFFSET_MISMATCH:
    "The upload got out of step with the server. Resume it to continue.",
  UPLOAD_UNAVAILABLE: "This upload cannot continue. Start it again.",
  USER_REQUIRED: "This action needs a signed-in user, not an API key.",
  VALIDATION_ERROR: "Some fields are invalid. Check them and try again.",
  VERSION_NOT_FOUND: "That version no longer exists.",
  VERSION_SOURCE_IN_USE: "That video is already used as a version.",
  VERSION_SOURCE_NOT_READY:
    "The new version's video has not finished processing.",
  VERSION_SOURCE_SAME_VIDEO: "A video cannot be a version of itself.",
  VERSION_SOURCE_WORKSPACE_MISMATCH:
    "Versions must come from the same workspace.",
  VIDEO_NOT_DRAFT: "Only draft videos can do that.",
  VIDEO_NOT_FAILED: "Only failed videos can be retried.",
  VIDEO_NOT_FOUND: "That video no longer exists.",
  VIDEO_NOT_READY: "The video has not finished processing.",
  VIDEO_QUOTA_EXCEEDED: "The workspace has reached its video limit.",
  VIDEO_UNAVAILABLE: "This video is not available.",
  WEBHOOK_NOT_FOUND: "That webhook no longer exists.",
  WORKSPACE_NOT_DELETED: "Only deleted workspaces can be restored.",
  WORKSPACE_NOT_FOUND: "That workspace no longer exists.",
  WORKSPACE_RESTORE_WINDOW_EXPIRED: "The workspace can no longer be restored.",
};

const BY_STATUS: Record<number, string> = {
  400: "The request was not valid. Check your input and try again.",
  401: "Sign in to continue.",
  403: "You do not have permission to do that.",
  404: "That item no longer exists.",
  409: "That conflicts with the current state. Reload and try again.",
  413: "The file is too large.",
  429: "Too many requests. Wait a moment and try again.",
};

const looksLikeCode = (value: string) => /^[A-Z][A-Z0-9_]+$/.test(value);

/** First problem from a Zod validation message, e.g. "password: Too small". */
function validationDetail(message: string): string | null {
  try {
    const issues = JSON.parse(message) as {
      path?: (string | number)[];
      message?: string;
    }[];
    const first = Array.isArray(issues) ? issues[0] : null;
    if (!first?.message) return null;
    const field = first.path?.length ? `${first.path.join(".")}: ` : "";
    return `Some fields are invalid. ${field}${first.message}`;
  } catch {
    return null;
  }
}

export function readableError(
  status: number,
  error: { code?: string; message?: string } | undefined,
): string {
  const code = error?.code;
  const message = error?.message?.trim();
  if (code === "VALIDATION_ERROR" && message) {
    return validationDetail(message) ?? ERROR_MESSAGES.VALIDATION_ERROR;
  }
  if (code && ERROR_MESSAGES[code]) {
    // Keep messages the API wrote for people; replace bare codes.
    return message && message !== code && !looksLikeCode(message)
      ? message
      : ERROR_MESSAGES[code];
  }
  if (message && !looksLikeCode(message)) return message;
  return (
    BY_STATUS[status] ??
    (status >= 500
      ? ERROR_MESSAGES.INTERNAL_ERROR
      : ERROR_MESSAGES.REQUEST_FAILED)
  );
}
