import { Image } from 'react-native';

/** The Ruby currency logo. Works inside <Text> too. */
export const Ruby = ({ size = 15 }: { size?: number }) => <Image source={require('./assets/ui/ruby.png')} style={{ width: size, height: size }} />;
