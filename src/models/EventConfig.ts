
export class EventConfig {
  public readonly id: string;
  public readonly eventName: string;
  public readonly uploadDeadline: Date;
  public readonly publicRelease: Date;
  public readonly celebrationTime: Date;
  public readonly uploadEnabled: boolean;

  constructor(
    id: string,
    eventName: string,
    uploadDeadline: Date,
    publicRelease: Date,
    celebrationTime: Date,
    uploadEnabled: boolean,
  ) {
    this.id = id;
    this.eventName = eventName;
    this.uploadDeadline = uploadDeadline;
    this.publicRelease = publicRelease;
    this.celebrationTime = celebrationTime;
    this.uploadEnabled = uploadEnabled;
  }

  canUpload(currentTime: Date): boolean {
    return (
      this.uploadEnabled &&
      currentTime.getTime() < this.uploadDeadline.getTime()
    );
  }

  isPublic(currentTime: Date): boolean {
    return currentTime.getTime() >= this.publicRelease.getTime();
  }

  hasCelebrated(currentTime: Date): boolean {
    return currentTime.getTime() >= this.celebrationTime.getTime();
  }
}
