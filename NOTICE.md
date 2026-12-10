# Parts made by others

Wake-Up Schedule includes these, under their own licences.

1. **"Hash without Sine", by Dave Hoskins** (https://www.shadertoy.com/view/4djSRW), under the MIT License:
   the functions `hash12`, `hash22` and `hash32` in `shaders/common.glsl`, used by every moving background. Its
   notice is at the top of that file, and goes with it into the try-out page (`docs/try/backgrounds.js`) and the
   iPhone script. The compiled backgrounds (`package/contents/shaders/*.qsb`) keep no comments, so the notice is here
   too:

   ```
   Copyright (c)2014 David Hoskins.

   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
   documentation files (the "Software"), to deal in the Software without restriction, including without limitation
   the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
   to permit persons to whom the Software is furnished to do so, subject to the following conditions:

   The above copyright notice and this permission notice shall be included in all copies or substantial portions
   of the Software.

   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
   THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
   CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
   DEALINGS IN THE SOFTWARE.
   ```

2. **The fonts DM Mono, Outfit, Nunito and Poppins**, under the SIL Open Font License 1.1: their notices are the
   `OFL-*.txt` files beside them in `package/contents/fonts/` and `docs/fonts/`.
3. **Qt 6** (the Windows app only), by The Qt Company Ltd. and other contributors, under the GNU Lesser General Public
   License, version 3. The app ships Qt's libraries unchanged, with the licence texts and a notice in
   `windows/licenses/`, which the installer and the portable zip carry as `windows\licenses`; the app's settings
   page links to it under About.
4. **Weather data by Open-Meteo.com** (the iPhone widget's optional weather), under CC BY 4.0, as the iPhone script
   says at its top.
