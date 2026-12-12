const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const SERVICE_CLASS = 'MoneyCheckNotificationListener';
const DEFAULT_PKG = 'com.moneycheck.app';

/**
 * Expo Config Plugin registering MoneyCheck's 100% on-device Android
 * NotificationListenerService for local banking/e-wallet draft detection.
 */
function withBankNotificationListener(config) {
  const pkg = config.android?.package || DEFAULT_PKG;
  const serviceName = `${pkg}.${SERVICE_CLASS}`;

  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (!app) return cfg;
    if (!app.service) app.service = [];

    const exists = app.service.some(
      (svc) => svc.$?.['android:name'] === serviceName,
    );
    if (!exists) {
      app.service.push({
        $: {
          'android:name': serviceName,
          'android:label': 'MoneyCheck Bank Auto-Import',
          'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
          'android:exported': 'true',
        },
        'intent-filter': [
          {
            action: [
              {
                $: {
                  'android:name':
                    'android.service.notification.NotificationListenerService',
                },
              },
            ],
          },
        ],
      });
    }
    return cfg;
  });

  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const srcFile = path.join(__dirname, `${SERVICE_CLASS}.kt`);
      const destDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        ...pkg.split('.'),
      );
      fs.mkdirSync(destDir, { recursive: true });
      const raw = fs.readFileSync(srcFile, 'utf8');
      const patched = raw.replace(/^package\s+[\w.]+/m, `package ${pkg}`);
      fs.writeFileSync(path.join(destDir, `${SERVICE_CLASS}.kt`), patched, 'utf8');
      return cfg;
    },
  ]);
}

module.exports = withBankNotificationListener;
