export type InvalidKnowledgeResponseReason =
  | "invalid_json"
  | "unexpected_shape"
  | "response_limit_exceeded"
  | "invalid_row"
  | "missing_identifier"
  | "invalid_response";

export class InvalidKnowledgeResponseError extends Error {
  constructor(readonly reason: InvalidKnowledgeResponseReason = "invalid_response") {
    super("Knowledge backend returned an invalid response.");
    this.name = "InvalidKnowledgeResponseError";
  }
}
