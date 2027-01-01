export class ImagePollPending extends Error {
  constructor(message: string, readonly submittedAt?: string) {
    super(message)
  }
}
