#!/bin/bash
# Builds the Expo project in ./app from ./mobile. Used by both apk.yml and deploy.yml.
set -e
N=$(git rev-list --count HEAD)
npx -y create-expo-app@latest app --template blank-typescript@sdk-58 --no-install
cp -r mobile/. app/
cd app
npm install
npm install @react-native-google-signin/google-signin
sed -i "s/BUILD = 0/BUILD = $N/" build.ts
npx expo install expo-application expo-file-system expo-secure-store expo-image-picker expo-image-manipulator expo-image expo-audio expo-video expo-updates react-native-webrtc@155.0.2 react-native-incall-manager@4.2.1
VC=${VC:-1} node -e "
const f=require('fs'),j=require('./app.json');
Object.assign(j.expo,{name:'Zeb Voice',slug:'zeb-voice',
  runtimeVersion:'3', // change only when native code or packages change (then a new APK is needed)
  updates:{url:'https://zeb-voice.03440512068j.workers.dev/ota/manifest-3.json',checkAutomatically:'ON_LOAD',fallbackToCacheTimeout:0}});
Object.assign(j.expo.android,{package:'com.zeb.voice',versionCode:Number(process.env.VC),permissions:['RECORD_AUDIO','CAMERA','MODIFY_AUDIO_SETTINGS','ACCESS_NETWORK_STATE','CHANGE_NETWORK_STATE','ACCESS_WIFI_STATE']});
f.writeFileSync('app.json',JSON.stringify(j))"
npx tsc --noEmit
