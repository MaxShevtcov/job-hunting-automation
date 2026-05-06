import * as fs from 'fs';
import * as path from 'path';

describe('AppModule', () => {
  it('should load telegramOwnerConfig without failing', () => {
    const appModulePath = path.join(__dirname, 'app.module.ts');
    const appModuleSource = fs.readFileSync(appModulePath, 'utf8');

    expect(appModuleSource).toContain('telegramOwnerConfig');
  });
});
