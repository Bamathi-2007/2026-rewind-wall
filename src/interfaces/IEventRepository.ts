
import type { EventConfig } from '../models/EventConfig';

export interface IEventRepository {
  getConfig(): Promise<EventConfig>;

  updateConfig(config: EventConfig): Promise<EventConfig>;
}
