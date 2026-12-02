import { createApp } from './app.js';
import { getConfig } from './config.js';

const config = getConfig();
const app = createApp({ config });

app.listen(config.port, () => {
  console.log(`Fast Audiobooks Web Server listening on port ${config.port} (${config.nodeEnv})`);
  if (!config.isOAuthConfigured) {
    console.warn(
      '[WARN] GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET chưa được cấu hình. Đăng nhập Google sẽ báo lỗi cho đến khi thiết lập biến môi trường.'
    );
  }
});
