/** Longest text sent to the model in one call; bounds the cost a single request can run up. */
export const AI_TEXT_MAX_LENGTH = 20000;
/** A language code as the app names languages: `es`, `en`, `pt-BR`. Only its English name goes in the prompt. */
export const AI_LANGUAGE_CODE_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/;
