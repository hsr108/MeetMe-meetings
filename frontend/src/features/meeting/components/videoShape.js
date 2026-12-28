// Lets the CSS fill a tile only with video of the same orientation: an upright phone video in a
// wide tile (or the reverse) is shown whole instead of cropped. Also runs when a phone rotates.
export const markVideoShape = ({ currentTarget: video }) => {
  video.dataset.shape = video.videoHeight > video.videoWidth ? "portrait" : "landscape";
};
