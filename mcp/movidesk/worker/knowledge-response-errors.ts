export class InvalidKnowledgeResponseError extends Error {
  constructor() {
    super("Knowledge backend returned an invalid response.");
    this.name = "InvalidKnowledgeResponseError";
  }
}
