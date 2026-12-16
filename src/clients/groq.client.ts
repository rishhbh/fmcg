import Groq from 'groq-sdk';
import env from '../config/env';
import logger from '../config/logger';
import { AppError } from '../errors/AppError';

export type GroqChatRole = 'system' | 'user' | 'assistant';

export interface GroqChatMessage {
  role: GroqChatRole;
  content: string;
}

export interface GroqCompletionOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}

export interface GroqCompletionUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface GroqCompletionResult {
  content: string;
  model: string;
  usage?: GroqCompletionUsage;
}

export interface GroqClientConfig {
  apiKey?: string;
  model?: string;
  sdkClient?: Groq;
}

export interface IGroqClient {
  complete(
    messages: GroqChatMessage[],
    options?: GroqCompletionOptions,
  ): Promise<GroqCompletionResult>;
  completeJson<T>(
    messages: GroqChatMessage[],
    options?: Omit<GroqCompletionOptions, 'jsonMode'>,
  ): Promise<T>;
}

export class GroqClient implements IGroqClient {
  public static readonly DEFAULT_MODEL = 'openai/gpt-oss-20b';

  private readonly apiKey?: string;
  private readonly defaultModel: string;
  private sdkClient?: Groq;

  constructor(config: GroqClientConfig = {}) {
    this.apiKey = config.apiKey ?? env.GROQ_API_KEY;
    this.defaultModel = config.model ?? env.GROQ_MODEL ?? GroqClient.DEFAULT_MODEL;
    this.sdkClient = config.sdkClient;
  }

  public static stripMarkdownCodeFences(raw: string): string {
    const trimmed = raw.trim();
    const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fencedMatch?.[1]) {
      return fencedMatch[1].trim();
    }
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  }

  private getClient(): Groq {
    if (this.sdkClient) {
      return this.sdkClient;
    }

    if (!this.apiKey) {
      throw new AppError('GROQ_API_KEY is not configured.', 500, 'GROQ_NOT_CONFIGURED');
    }

    this.sdkClient = new Groq({ apiKey: this.apiKey });
    return this.sdkClient;
  }

  public async complete(
    messages: GroqChatMessage[],
    options: GroqCompletionOptions = {},
  ): Promise<GroqCompletionResult> {
    const client = this.getClient();
    const model = options.model ?? this.defaultModel;

    try {
      const response = await client.chat.completions.create({
        model,
        messages,
        temperature: options.temperature ?? 0.2,
        ...(options.maxTokens !== undefined ? { max_completion_tokens: options.maxTokens } : {}),
        ...(options.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      });

      const content = response.choices[0]?.message?.content?.trim() ?? '';
      const usage = response.usage
        ? {
            promptTokens: response.usage.prompt_tokens,
            completionTokens: response.usage.completion_tokens,
            totalTokens: response.usage.total_tokens,
          }
        : undefined;

      logger.debug({ model: response.model ?? model, usage }, 'Groq completion succeeded.');

      return {
        content,
        model: response.model ?? model,
        usage,
      };
    } catch (err) {
      logger.error({ err, model }, 'Groq completion request failed.');
      throw err;
    }
  }

  public async completeJson<T>(
    messages: GroqChatMessage[],
    options: Omit<GroqCompletionOptions, 'jsonMode'> = {},
  ): Promise<T> {
    const result = await this.complete(messages, { ...options, jsonMode: true });

    if (!result.content) {
      throw new AppError('Groq returned an empty JSON response.', 502, 'GROQ_EMPTY_RESPONSE');
    }

    const cleanedContent = GroqClient.stripMarkdownCodeFences(result.content);

    try {
      return JSON.parse(cleanedContent) as T;
    } catch (err) {
      logger.error({ err, content: cleanedContent }, 'Failed to parse Groq JSON response.');
      throw new AppError('Groq returned invalid JSON.', 502, 'GROQ_INVALID_JSON');
    }
  }
}

export const groqClient = new GroqClient();

export default groqClient;
