import 'uikit-lit/styles/fleet-base';
import 'uikit-lit/styles/fleet-list';
import 'uikit-lit/styles/fleet-toolbar';
import 'uikit-lit/styles/fleet-workspace';
import 'uikit-lit/styles/fleet-dialog';
import '../node_modules/uikit-lit/dist/foundation/system-fonts.js';
import '../node_modules/uikit-lit/dist/components/templates/window.js';
import '../node_modules/uikit-lit/dist/components/atoms/button.js';
import '../node_modules/uikit-lit/dist/components/atoms/image-view.js';
import '../node_modules/uikit-lit/dist/components/atoms/switch.js';
import '../node_modules/uikit-lit/dist/components/atoms/text-field.js';
import '../node_modules/uikit-lit/dist/components/atoms/search-text-field.js';
import '../node_modules/uikit-lit/dist/components/atoms/activity-indicator-view.js';
import '../node_modules/uikit-lit/dist/components/molecules/content-unavailable-view.js';
import '../node_modules/uikit-lit/dist/components/organisms/menu.js';
import '../node_modules/uikit-lit/dist/components/atoms/icon-tile.js';
import { UIImage } from '../node_modules/uikit-lit/dist/foundation/image.js';

// SF Symbols the approved card uses that the kit's open set does not bundle.
const files = import.meta.glob('../node_modules/@phosphor-icons/core/assets/regular/arrow-up-right.svg', {
  eager: true, query: '?raw', import: 'default',
});
UIImage.registerBundledSvgSymbols({ 'arrow.up.right': files['../node_modules/@phosphor-icons/core/assets/regular/arrow-up-right.svg'] });
