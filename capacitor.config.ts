import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.getsparkd.sazon',
  appName: "Spark'd Sazon",
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
