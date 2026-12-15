import { CdDiskArtwork } from "./CdDiskArtwork";
import { FullscreenTrackInfo } from "./FullscreenTrackInfo";
import { FullscreenTransportControls } from "./FullscreenTransportControls";
import { LyricsChoiceControl } from "./LyricsChoiceControl";
import { NextSongsPreview } from "./NextSongsPreview";

interface PortraitCdPlayerProps {
  onClose?: () => void;
}

/**
 * Portrait no-lyrics player: circular CD-style artwork with a progress ring,
 * transport controls, the lyrics choice control and an up-next strip.
 */
export function PortraitCdPlayer({ onClose }: PortraitCdPlayerProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col px-[20px] pb-[16px] pt-[44px]">
      <div className="pointer-events-auto">
        <FullscreenTrackInfo onClose={onClose} />
      </div>

      <div className="pointer-events-auto flex min-h-0 flex-1 items-center justify-center py-[14px]">
        <CdDiskArtwork />
      </div>

      <div className="pointer-events-auto flex flex-col gap-[16px]">
        <FullscreenTransportControls onClose={onClose} />
        <div className="flex justify-center">
          <LyricsChoiceControl />
        </div>
      </div>

      <div className="pointer-events-auto mt-[18px]">
        <NextSongsPreview />
      </div>
    </div>
  );
}

export default PortraitCdPlayer;
