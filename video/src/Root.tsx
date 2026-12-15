import { Composition } from 'remotion';
import { CommitHistory } from './CommitHistory';

export const Root: React.FC = () => {
  return (
    <>
      <Composition
        id="CommitHistory"
        component={CommitHistory}
        durationInFrames={690}
        fps={30}
        width={1080}
        height={1920}
      />
    </>
  );
};
