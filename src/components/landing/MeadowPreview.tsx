import MeadowAvatar from "@/components/peer/meadow/MeadowAvatar";
import MeadowScenery from "@/components/peer/meadow/MeadowScenery";
import "@/components/peer/meadow/meadow.css";

/** The real Heart-to-Heart Meadow, drawn still, with two people talking in it. */
const MeadowPreview = () => (
  <div className="mdw absolute inset-0" aria-hidden>
    <MeadowScenery />
    <div className="absolute left-[41%] top-[47%] w-[8.5%] -translate-x-1/2 -translate-y-1/2">
      <MeadowAvatar avatar="dino-blue" className="w-full" />
    </div>
    <div className="absolute left-[58%] top-[49%] w-[8.5%] -translate-x-1/2 -translate-y-1/2">
      <MeadowAvatar avatar="fox-amber" className="w-full" />
    </div>
  </div>
);

export default MeadowPreview;
