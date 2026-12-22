import { Injectable } from '@angular/core';
import { Storage } from '@ionic/storage-angular';

@Injectable({
  providedIn: 'root',
})
export class StorageService {
  private initialized = false;
  private lastUpdate: Promise<void> = Promise.resolve();
  public serverUrl: string = '';

  constructor(private storage: Storage) {}

  async init() {
    if (this.initialized) {
      return;
    }

    this.initialized = true;
    await this.storage.create();
    await this.initializeDefaultData();
    this.serverUrl = (await this.storage.get('serverUrl')) || '';
  }

  // TODO verificar
  // Algumas das estruturas abaixo não condizem com uma listagem (array)
  private async initializeDefaultData() {
    const defaults = {
      classrooms: [],
      contentLessonPlans: [],
      contentRecords: [],
      disciplines: [],
      examRules: [],
      // frequencies: null,
      // lessonPlans: null,
      schoolCalendars: [],
      students: [],
      // teachingPlans: null,
      unities: [],
      user: null,
    };

    for (const [key, value] of Object.entries(defaults)) {
      const existingValue = await this.storage.get(key);

      if (existingValue === null) {
        await this.storage.set(key, value);
      }
    }
  }

  async set(key: string, value: any) {
    await this.storage.set(key, value);
  }

  async get(key: string) {
    return await this.storage.get(key);
  }

  // Lê, altera e grava uma chave, uma alteração por vez: duas alterações
  // simultâneas leriam o mesmo valor, e a última gravação desfaria a outra.
  update(key: string, change: (current: any) => any): Promise<void> {
    const update = this.lastUpdate.then(async () =>
      this.set(key, change(await this.get(key))),
    );
    this.lastUpdate = update.catch(() => undefined);

    return update;
  }

  async remove(key: string) {
    await this.storage.remove(key);
  }

  async clear() {
    await this.storage.clear();
  }
}
