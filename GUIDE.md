# Pearl Garage guide

[Back to README](README.md) · [Open the garage](https://wyu6609.github.io/pearl-garage/)

## Quick links

- [Exploded view](#exploded-view) and [accessories](#builds-and-presets)
- [Free drive](#free-drive), [crash tests](#crash-tests) and [scenic drive](#drive)
- [Service log](#service-log) and [records and privacy](#records-and-privacy)
- [Local development](#local-development) and [deployment](#deployment-notes)

## Explore Pearl in 3D

The intro draws from ten one-liners. With session storage available, consecutive refreshes in the same tab use different lines. As the title clears, the LED guides sweep outward from the grille and the projectors light up. The 1.9-second sequence leaves the saved Hybrid setting and audio untouched. Interacting with the viewer cancels the sequence. Reduced motion skips it.

Use the **Cinematic mode** icon above Pearl to watch a slow exterior orbit. It fills the browser window on devices without native fullscreen. Tap or move the pointer to reveal pause and exit. Drag to pause and rotate, or use Space with the canvas focused. Escape or the exit icon restores the previous view, zoom and spin state. Cinematic mode starts paused with reduced motion enabled.

The overview opens directly into the interactive 3D view. Pearl’s name, model and caption fade in and out whenever you load or refresh the overview. Switching sections skips the intro. The title stays hidden after the intro. The information icon at the top right opens **Vehicle details**. Pearl rotates beside the specifications on desktop and above them on mobile. Pause rotation or drag to inspect the car. Expand **Current build** to check the simulated equipment. **Vehicle record** keeps the original vehicle information. Edit mileage on the main odometer card. Open **Drive** to choose the scenic loop or **Free drive**. The button also indicates when the engine is on or the hybrid is ready. Open it to see the simulation label. Mileage and next service sit below the viewer. Tap the circular arrow beside the camera to toggle 360° rotation. Dragging, zooming or opening a detail view pauses it. The single row below the car keeps spin, camera and **Explode** within reach. Tap the current view (initially **Exterior**) to reveal the other views and **Doors**. Open **Accessories** with the luggage icon. Choosing a view closes its menu. Press Escape to dismiss a menu. A red ring highlights **Explode** periodically unless reduced motion is on. The phone slider icon opens the extra controls. Open **Controls** for the lights, hybrid simulation, audio, panel and camera controls. On touchscreens, drag in any direction on the model to rotate or tilt, and pinch to zoom. Start a swipe outside the viewer to scroll the page. Keyboard controls include the arrow keys, plus, minus and Home. Home or **Reset** closes the openings and restores the starting view.

- Tap the **camera** beside the spin button to download the current garage view as a PNG. It keeps the angle, zoom, accessories, lighting and studio background and leaves out all page controls and captions. You can capture a frame during an animation without pausing it.
- Tap a door, the hood or the liftgate to move it, or choose **Open all**. The **Doors** menu has individual views for both rows. Choose a door again to close it. **Open all** gives one exterior chirp and one hazard flash. Once the last panel latches, Pearl chirps once and flashes twice. Opening a door cancels a pending lock. The synthesized chirp follows the **Garage sounds** setting. The flashes work even with the hybrid system off.
- Tap either front headlight or press **L** in the exterior view to inspect the bi-LED projector, stepped light guides and reflector facets. Drag to change the viewing angle or zoom to see the lens coating. Tap again or press **L** to return.
- **Engine** opens the hood and centers the 2.5 L engine, inverter and orange high-voltage cables. **Trunk** raises the liftgate to reveal four gray cats, each in its own padded carrier. Tap a carrier to inspect one cat, even with the bikes mounted. Tap again to see all four.
- **Cabin** puts you behind the wheel. The driver’s seat stays empty in Park, even with hybrid power on. Drag to look around. Tap a visible front or rear door panel or its handle to open or close it without leaving **Cabin**. The door stays in position when you switch to **Exterior**. Tap the ignition beside the wheel to switch hybrid power on or off. The gauges show a small blue symbol only when **High beams** are on. The daytime running lights work without a dashboard icon. Use the toolbar to control the beams and **Sound**. **Exterior** returns to the outside without changing the openings or power state.
- Look up in **Cabin** to see the single smoked moonroof. The rearview and door mirrors reflect the model using cached views that refresh after doors and the hatch move. Open the rear doors from the exterior to see the patterned fabric, front bolsters and blue stitching. Tap the shifter or press **C** to inspect the center console. Tap again or press **C** to return. The blue front struts are easiest to see from the side. Both black frames have a red TOYOTA wordmark. The default plates use the generic New Jersey [MVC sample](https://www.nj.gov/mvc/vehicles/standplates.htm) lettering.
- Select the information icon beside Pearl’s name for owner-supplied vehicle specifications. The 176 hp figure describes the gasoline engine alone. The weight class shows a rating range.

Pearl’s custom Three.js model approximates the RAV4 Hybrid SE using photos and vehicle outlines. Gloss-black trim connects the smoked taillights and matches the door handles, badges, mirrors and optional two-level spoiler. Four shallow ridges rise from the roof behind the moonroof and taper away on either side of the antenna. The pearl-white roof flows into both rear pillars above the narrow black strip. The gloss-black spoiler sits on the liftgate above the recessed stop lamp. Both openings are modeled through the spoiler and move with the liftgate. Each door carries its own pearl-white side molding. The rear doors have raised gloss-black AWD emblems near the lower trailing corners. The six gloss-black Auto Clover C029-style rain guards follow the window frames. Four move with their doors and the short back pair stay over the fixed quarter windows. The rear quarter has a flush fuel door on the driver’s side, wraparound smoked lamps and an angular black bumper above the charcoal lower panel. The 18-inch gloss-black SE wheels have five pairs of faceted spokes, recessed lug nuts and silver Toyota emblems on black center caps. The tires carry staggered all-terrain tread with raised shoulder blocks. The smoked glass reflects the studio lights and lightens for the driver in Cabin. The model also includes a rear hitch and a yellow, orange and red grille badge on a gloss-black base. The interior dimensions and component placement are approximate. The renderer loads on the overview and falls back to the original vehicle photo when WebGL 2 is unavailable. The Three.js license is included in the public folder.

### Builds and presets

Open **Accessories** (**Build** on narrow phones). Drag to turn Pearl or tap a door, the hood or the liftgate to open or close it from any tab. The bike rack or hitch spare swings clear before the liftgate rises. On phones you can scroll the smaller Accessories tray while keeping the car in view. The passenger uses the right-side doors while boarding and leaving. Once seated, she reacts when you open her front door. Both **Accessories** and **Vehicle details** stay open while you interact with the preview. Use **×** or **Escape** to close either panel. On mobile, swipe down on the handle or pull down from the top of the list.

Under **Paint**, choose a gloss swatch, open the color picker, adjust the red, green and blue channels (0 to 255), or enter a six-digit hex code. The body changes immediately. The mirror caps, trim and optional spoiler stay black. The reset arrow restores Blizzard Pearl without changing equipment. The finish carries into **Exploded View** and saved build previews. Impact Lab uses the stock test car.

Choose **Presets** for Original Pearl, Street Sport, Overland or Weekend Explorer. These presets use Blizzard Pearl. With animations enabled, Pearl removes displaced hardware and fits only the parts that change. Original Pearl restores the factory roof cap and SE wheels. The other three presets include the gloss-black spoiler. **Reset view** and Home leave paint and equipment in place.

Pearl remembers your current setup across reloads and page changes, even if you leave during a fitting. **Save build** keeps a named copy. Under **My builds**, select a copy to fit it, or open its menu to rename, duplicate, replace or delete it. Changing the car never overwrites a named copy unless you confirm **Replace**.

Use **Skip** to finish the entire selection, or turn on **Instant installs** to skip future installation and removal sequences for individual parts, presets and named builds. **Instant installs** starts off. Turning it on saves that preference for your next visit. The tray stays open while you work. You can still open the roof box or unfold the tent. The paint, equipment, named copies and switch are stored locally for this browser and site. Clearing site data removes them. When storage fails, changes last only until you reload the page.

### License plates

Tap either plate in the garage or choose **Edit plate** under **Controls**. Pick New Jersey, New York, Delaware or California. **Randomize** generates a number in the selected state’s passenger format. You can also type one to seven letters or digits. **Save plate** updates both ends of Pearl and remembers the design in this browser. **Restore sample** selects the original New Jersey design. The editor does not check registration or availability.

### Rear spoiler

Pearl starts with the pearl-white factory roof cap and its recessed center brake light. In Park, select **Accessories** > **Spoiler** to fit the gloss-black extension. It wraps around the cap from the liftgate seam, with two raised sections and a low center above the brake light. Select it again to remove the extension. The cap and brake light stay on the liftgate. The spoiler works independently of Sport, and **Exploded view** shows your selection.

### Off-road accessories

In Park, open **Accessories** and mix and match the off-road upgrades. Tap a fitted item again to remove it. Drag to take over the camera during installation, or enable reduced motion to skip the sequence.

- **Ditch lights** opens the hood to fit two slotted brackets. Each bracket bolts to the underside and wraps over the rear edge. The hood closes, the LED pods settle onto their swivels, and both lights aim outward. Open **Engine** to see the mounts move with the hood.
- **Wheels + lift** adds a **2-inch suspension lift**, four BFGoodrich All-Terrain T/A KO2 tires on 17-inch bronze wheels, and **four 1-inch spacers**. The modeled wheels move 43.4 mm outward, including the 18 mm wheel offset. Each spacer slides onto the bare hub before the impact wrench tightens the lug nuts in a star pattern.
- **Hitch spare** seats the swing-away carrier in the 2-inch receiver, locks the pin, mounts the KO2 spare and fits its hub camera. Choose **Trunk** or tap the spare to swing the carrier away from the hatch. The plate travels with the arm. Free Drive uses the hub camera when reversing.
- **Grille lights** opens the hood and clips four amber LEDs into the grille. Watch the sight shield come off, the Y-harness lower behind the grille and each plug latch in sequence. The parking light leads connect before the cover and hood close. The layout follows [iJDMTOY's RAV4 kit](https://store.ijdmtoy.com/products/4pc-smoked-trd-style-front-grille-amber-led-lighting-kit-for-toyota-2019-up-rav4).
- **Bull guard** fits a low tubular guard, vented skid plate, red shackles and two white lamps flanking the license plate. The animation follows the [LP Aventure installation guide](https://device.report/m/8cba24039d82229c937296740804050b7f3697a1f2093a3b803872d6800faa2e.pdf). The front splash shield comes off, the crossbar bolts onto the radiator support and a jack raises the guard from below. Rear bolts and front nuts secure the rails. On Sport, two removable splitter inserts make room for the rails. The shape draws on [LP Aventure's RAV4 guard](https://lpaventure.com/products/lp-aventure-bumper-guard-2019-2021-toyota-rav4).
- **Prinsu rack** installs the platform, flood bar, awning, camp case, bedroll, recovery boards and Starlink Mini. A slotted side panel carries a red fuel pack over the driver's side rear quarter window.

The **Overland** preset includes both front accessories. **Lights on** and **Lights off** control all fitted off-road lamps together. The spare shares the receiver with the bike rack. Removing the spare restores the bike rack if it was previously fitted. The Prinsu rack, roof box and tent replace one another. Removing the current roof accessory leaves only the factory rails.

### Sport kit

In Park, choose **Accessories** > **Sport** to fit a 2-inch spacer on each hub followed by gloss-black five-spoke 22-inch wheels with 255/25 R22 Continental SportContact 7 tires. Sport also smokes the headlight lenses. While the wheels are off, the spray guns paint all four brake calipers strut blue. Removing Sport sprays the castings gray again. The projector beams and running lights still work. Once the gloss-black splitter, skirts and diffuser are in place, the simulated air suspension settles Pearl 143 mm below stock, leaving 30 mm under the front splitter. The body rises slightly in motion and when tilting the bike rack. Remove Sport to restore the original stance, wheels, caliper finish and clear lenses.

**Sport** and **Wheels + lift** replace each other at the hubs. Both work with the other roof, lighting and hitch accessories. These are visual models with illustrative dimensions. **Exploded view** shows the fitted build, with **Sport** and **Off-road** tabs for the installed hardware. Select a part and move the separation slider to trace it back to its mount. Drive and Free Drive retain your setup. Impact Lab uses the stock test car.

### Roof accessories

Select **Accessories** > **Roof box** to fit the Thule crossbars, tighten all four mounts and lower the gloss-black **Thule Motion 3 XL Low**. The shell uses [Thule’s published dimensions](https://www.thule.com/en-us/cargo-carrier/car-top-carrier/thule-motion-3-xl-low-_-639450) of 84.8 × 35 × 14 inches, with 12 inches above the bars. Tap the box from either side or press **Roof box** again to lift the lid. Inside are two packing cubes, two duffels, a hard-shell suitcase and a sleeping bag. Tap again to close. **Remove** closes the box and takes it off with the crossbars.

Tap **Roof tent** to install the [Prinsu platform](https://prinsu.com/product/toyota-5th-generation-rav4-roof-rack/) and secure the folded shell on [four low-profile mounts](https://prinsu.com/product/prinsu-tent-mounts/). Tap the tent or its button again to deploy the wedge and ladder. Repeat to pack up. **Remove roof tent** takes the tent and platform off. The cargo box uses Thule crossbars. Switching between the tent and box swaps the mounts automatically. Drag to take over the camera. Drive, Cinema and Exploded view fold the tent for travel. Either accessory can accompany the bikes. **Original Pearl** restores the default setup with the spoiler fitted. These are visual simulations of fit and movement.

### Exploded view

In **Chassis** > **Bumpers** > **Front bumper**, the painted lip above the grille, grille surround and both lower corners form one **Front bumper cover**. Tap any of these surfaces to highlight the entire cover. The black garnish, grille, side inserts and lower valance separate independently.

Select **Explode** or open [Exploded view](https://wyu6609.github.io/pearl-garage/explodedview/) to separate the vehicle. Drag the separation slider or press **Assemble** to reverse the animation. Rotate and zoom as in the garage. Tap a part to highlight and identify it, then zoom toward it. A dashed line traces its travel as you adjust the slider. Both rear seatbacks are upright for inspection. Leaving inspection restores the loaded trip configuration. **Fit to view** restores the system framing. **Done** or Escape returns to the garage.

Inspection pauses the parked engine and hybrid audio. **Garage sounds** controls the separate mechanical effects for disassembly, reassembly and slider movement. The parked cycle resumes on exit with the previous ignition and mute settings.

- **Whole car** → **Roof** lifts the panel and headliner together. The glass, both gloss black rails and their hardware separate above the panel.
- **Whole car** shows both sides. **Headlight** and **Tail light** each open one representative left assembly directly. The tail light separates into the outer quarter-panel lamp and the inner liftgate lamp. **Wheels & brakes** isolates a front or rear wheel and its brake hardware.
- **Whole car** → **Doors** opens the four side doors and the liftgate for individual inspection. Follow the glass, seals, inner structure, hardware and trim as they separate.
- **Chassis** → **Frame**, **Trim** and **Bumpers** isolate the unibody, wheel arches and sills, and the front and rear impact structures with their covers, retainers and fasteners.
- **Chassis** → **Hitch** shows the permanent 2-inch receiver with or without the bike rack. The model follows the [CURT Class 3 #13416](https://www.curtmfg.com/part/13416) and its [four-bolt mounting layout](https://assets.curtmfg.com/masterlibrary/13416/installsheet/13416_INS.PDF). The welded hitch stays together. Only the four bolts and their conical washers separate. Dimensions and travel are approximate.
- **Whole car**, **Chassis** and **Frame** all reveal the underfloor spare as the car separates. At 40%, the board stands upright in the groove. Continue to 100% to lift out the scissor jack, bag, holder, center fastener and temporary spare. **Assemble** puts them back and lowers the deck. The layout follows [Toyota’s 2022 guide](https://assets.sia.toyota.com/publications/en/om-s/OM22V1QRG/pdf/OM22V1QRG.pdf#page=62).
- **Underside** → **Under cover** isolates the molded shield, access panel and fasteners. The four inner wheel arch liners move with the chassis inspection.
- **Chassis** → **Wiring** → **Engine bay**, **Body** or **Sensors** opens a closer inspection. Cabin wiring stays behind the trim elsewhere. **Wiring** isolates the 12 V looms from the engine bay through the dashboard, steering column, doors and cargo area. Select a connector, fuse block or branch to see its name. The forward camera sits at the windshield, the front radar behind the emblem, the blind spot radars inside the rear bumper and the backup camera on the liftgate.
- **Engine** shows the inline four, ignition coils, sensors, intake, power electronics and transaxle. For the color-coded harnesses and their connectors, open **Chassis** → **Wiring** → **Engine bay**. **Hybrid** includes the battery cooling fan and ducts, control electronics, and the inverter coolant circuit. Routing, fuse positions, wire colors and terminals are illustrative. Use factory documentation for service work.
- Choose **eCVT** from Engine or Hybrid for the P710, then choose **MG1**, **MG2** or **Power split** to inspect the generator, traction motor or planetary gearset. **Back** returns to the parent system.
- With the rack installed, choose **Bikes** to inspect the carrier and either Trek Madone separately. Both bikes lift away from the cradles before the wheel, brake, frame and drivetrain parts separate.
- **Hybrid** → **Battery** shows the individual cell IDs C001 to C070. These labels identify the modeled parts and are illustrative.
- **Hybrid** traces the orange cables between the inverter, front drive, battery under the rear seat and electric rear axle.
- **Underside** isolates the suspension, brakes, exhaust, fuel tank and shields.

The mechanical model illustrates the layout and relationships between components. Individual shapes, placement and fastener counts are approximate.

### Teardrop camper

Choose **Accessories** > **Parts** > **Camper**. Watch the coupler drop onto the ball, the jack fold up and the chains and lighting plug connect. Tap either side door for the sleeping cabin, or the rear hatch for the galley. The two openings work independently. **Brake check** tests both rear lights. The camper shares Pearl's plate and follows the hitch in Drive and Free Drive.

**Exploded view** > **Camper** separates the **Hitch**, **Running gear**, **Shell**, **Doors**, **Cabin** and **Galley**. Select a part, then scrub the slider to see where it belongs. You can inspect the sleeping area and kitchen with the doors closed.

The model uses [Road Toad's Abode dimensions](https://roadtoadcampers.com/rt-specs.htm) with the 13-inch wheel option. The 8-foot cabin and rear galley have custom furnishings. Road Toad lists 470 lb dry and a 1,000 lb maximum gross weight. The [2022 RAV4 Hybrid manual](https://cdn.dealereprocess.org/cdn/servicemanuals/toyota/2022-rav4hybrid.pdf#page=198) lists 1,750 lb towing capacity and a 1,000 lb unbraked limit. This visualization does not calculate loaded weight, tongue load or braking performance.

### U-Haul 5×8 trailer

Choose **Accessories** (or **Build** on mobile), then **Parts** and **U-Haul 5×8 trailer**. It shares the receiver with the camper, bike rack and hitch spare. Choosing one replaces the other. Save the trailer with any compatible roof, wheel and lighting setup.

Tap the rear door or choose **Open door** to see the moving load. The PC sits in foam on the floor. An upright carton protects the curved monitor, and the keyboard and headset share a padded tray on the dresser. The packaging is cut away so you can see the electronics. Tap the cargo to close the door.

With the trailer attached, **Exploded view** opens on Pearl and the complete trailer. Select **U-Haul** for a closer look at the **Hitch**, **Running gear**, **Box**, **Rear door** or **Cargo**. Select a part and drag the separation slider to trace it back to its mount or packing slot. The cargo is available even if you haven't opened the door.

The plate stays on the sill and shares Pearl's plate editor, design and number. Use **Brake check** to light both sets of brake lamps for three seconds. **Controls** > **Garage sounds** covers the drawbar, pin, retainer, rolling tires, coupler, safety chains, plug and overhead door.

The [U-Haul 5×8 cargo trailer](https://www.uhaul.com/Trailers/5x8-Cargo-Trailer-Rental/AV/) and [CURT 56434](https://www.curtmfg.com/56434) informed the proportions, 2-inch ball and powered four-flat lighting connection. The lighting simulation combines stop and turn signals on each side. Drive and Free Drive animate the pivot and wheel rotation. The trailer is a visual accessory with no separate collision or braking physics. Impact Lab uses the stock car.

### Bike rack

Select **Accessories** > **Bike rack** to start a ride for two. The camera pans to the hitch as the **Yakima RidgeBack 2** slides into place, unfolds and takes two Trek bikes. The wider passenger-side view keeps the rack and doors in frame. While the rack goes on, the passenger puts both helmets on the rear seat behind her, closes the door and gets in up front. The second restraint locks as she settles into her seat, about 11.6 seconds after the pan begins. Starting **Drive** early finishes loading immediately.

While parked, she glances around, shifts her weight and brushes back her hair. Open her front door while she is seated to get a quick frown, a palm-up gesture and a small head shake. She settles back on her own.

Switch to **Driver** or turn toward her in **Cabin** to see her glance over. She looks out the window, shifts in her seat, plays with her hair and reacts to remarks from the driver and nearby traffic. After about 19 seconds seated in the garage or on the road, she takes out a phone, scrolls through photos, looks up and reads a little more before putting it away. Subsequent visits vary in length and timing. Pausing freezes the scene. With reduced motion, her gestures are slower and smaller.

Tap the bicycle again in the garage to unload. The camera centers on the rack as the bikes come off, the arms fold and the rack slides out of the hitch. While the bikes come off, she gets out, opens the rear passenger door and picks up both helmets by their straps. She closes the door and carries them past the front of the car and out of view. Drag to take over the view at any time. Reduced motion cuts directly to the hitch. The rack leaves the hitch as she clears the edge of the shot. Choosing Original Pearl clears the rack.

With the bikes installed, tap the liftgate or choose **Trunk**. The mast tilts back on its lower hinge before the liftgate rises. Close the liftgate to bring the rack upright again. This loaded tilt is a simulation feature. The [RidgeBack instructions](https://assets.yakima.com/product/instructions/8002457/1) show unloading the bikes and folding the arms before tilting the real carrier.

### Traveling with the cats

Open the rear door behind the driver to see the two duffels on the folded seat. The opposite seat stays upright for the bike helmets. Four compact carriers sit in two rows, leaving open space along the sides of the trunk. The upper pair sits slightly farther forward to clear the sloping rear glass. From the open hatch, the light blue and gray carriers sit above the orange and beige ones. Each has a vented shell, a darker base and a wire gate. Each cat has its own muzzle, ear shape, eye color and coat pattern. Look closer to see the cats breathe, blink, twitch their ears and open their mouths when they meow.

With the hatch open, one cat may call and another may answer. In **Drive** and **Free drive**, calls become more urgent in short groups at 32 mph and settle down below 26 mph. The calls use [eight recordings of real cats](public/audio/CREDITS.txt). Use **Garage sounds** when parked or the speaker button during a trip. Reduced motion keeps the cats still.

### Free drive

Open **Drive** and choose **Free drive** to explore the endless studio grid. On a keyboard, hold ↑ to accelerate and steer with ← and →. Hold ↓ to brake, stop and reverse. Hold **Space** or both ↑ and ↓ to brake without changing gears. W, A, S and D work too. Hold the left mouse button and drag to look around. Use the wheel to zoom in either camera. On a phone or tablet, drag or pinch the top half of the screen to look around or zoom. Drag the bottom half to operate the floating analog stick. Drag up to accelerate, left or right to steer and down to brake or reverse. Drag farther for stronger input and release to coast. The two touch gestures work independently, even if a finger crosses the midpoint.

Follow the checkered line and white arrows for a 386 m circuit. Turn left off the main straight for the slalom, figure eight, 12 offset cone gates and six open perpendicular parking bays. To the right, three parallel parking gaps get tighter as you go. You can leave the circuit and keep driving on the open grid.

#### Crash tests

Drive into the yellow **Crash test** garage left of the starting straight. When stopped, the **Crash test** shortcut lines you up outside. Drive forward and Pearl brakes, shifts into Park and enters the lab. Both rear backrests are upright for the test. Four belted dummies occupy the front and outer rear seats. The road-trip cargo and normal seat position return when you leave.

Inside **Impact Lab**, black-and-yellow targets track the body panels and wheel centers. High-speed cameras face each row of dummies. Colored sensor leads run to the data recorder strapped to the cargo floor. Rotate the view toward the rear hatch to see the recorder through the glass.

The lab prepares the windows automatically. During a frontal countdown, both front windows roll down while the fixed triangles and rear glass stay in place. In a side test, both doors on the struck side keep their glass. The opposite door glass is removed for filming. Other full-vehicle tests start with closed windows. The head restraint test uses a separate sled.

**Impact** starts at 50 mph. Drag **Impact speed** from 5 to 150 mph or use the arrow keys on the focused slider. The readout follows the thumb. The launcher moves its starting position to reach the selected speed at contact. **Replay** keeps the test and speed. **Back to tests** returns to the chooser with your speed saved. Select **Balcony** to see the driver watching from the gallery, joined by the cycling companion if bikes are installed. Select it again to hide the feed. It starts closed and is available indoors in the trackside view.

- **Frontal** launches Pearl into a fixed barrier. At 50 mph the bumper crushes first, then the hood folds. The left lamp and sections of the grille and bumper separate to expose the cooling pack. Both front airbags and roof curtains deploy.
- **Driver side** or **Passenger side** launches a 1,900 kg unmanned SUV into the selected side of stationary Pearl. At 50 mph it hits the front door and center pillar. Its nose folds around the door and pillar. The door dents, glass and trim break away, and the curtain and seat bag on the struck side inflate. The simulation calculates both vehicles’ motion from the same contact pulse. The offset strike rotates Pearl as it slides.

At 60 mph and above, simulated dyed fluid sprays and pools under the damaged area after contact. The threshold is a visual effect for the game. Pausing or scrubbing the timeline also controls the windows and fluid.

Light impacts leave the installed glazing and larger body panels in place. Above 50 mph, deeper loads deform the cabin. Above 130 mph, the center structure starts to tear after the initial crush. From 145 mph, two sections separate along the center pillars and floor. The wheel mounts, rows of seats and cabin feeds move with their sections. At 150 mph a scripted rear restraint failure releases one mechanical test dummy through the opening. These are extreme game scenarios. Speed alone cannot establish whether a particular vehicle would separate or an occupant would be ejected.

The other two tabs use their own test conditions and report measurements instead of awarding stars. Choose a card, adjust the available settings and select **Start test**.

| Tab | Test | What to compare |
| --- | --- | --- |
| Structure | Rollover | Run a 35, 40, 45 or 50 mph fishhook. Compare the static stability factor, body roll and inside wheel lift. |
| Structure | Roof strength | Watch a tilted platen load the roof rail through 127 mm. Compare peak force with simulated vehicle weight. |
| Rear & ADAS | Head restraints | Compare 40 and 85 mm headrest gaps using the same rear-impact sled pulse. Watch the contact marker and head lag. |
| Rear & ADAS | Front AEB | Brake for a stationary vehicle or moving pedestrian surrogate. Compare stopping clearance or contact speed. |
| Rear & ADAS | Rear AEB | Reverse toward a bollard or crossing vehicle. Watch the sensor fan and listen for proximity and cross-traffic alerts. |
| Rear & ADAS | Lights & ADAS | Compare low and high beams on a dark course, then watch lane correction, blind-spot intervention and a forward warning followed by driver braking. |

The lab borrows concepts from [NHTSA rollover testing](https://www.nhtsa.gov/ratings), the historical IIHS [roof](https://www.iihs.org/ratings/about-our-tests/roof-strength) and [restraint](https://www.iihs.org/ratings/about-our-tests/head-restraints) tests, and the [vehicle](https://www.iihs.org/ratings/about-our-tests/front-crash-prevention-vehicle-to-vehicle), [pedestrian](https://www.iihs.org/ratings/about-our-tests/front-crash-prevention-pedestrian), [rear](https://www.iihs.org/ratings/rear-crash-prevention), [lighting](https://www.iihs.org/ratings/about-our-tests/headlights) and [assistance](https://www.nhtsa.gov/vehicle-safety/driver-assistance-technologies) programs. All thresholds, equipment behavior and results are illustrative. They carry no official rating or claim about this trim’s actual equipment. The model has no crash-test validation. See [NHTSA’s validation limits](https://www.nhtsa.gov/research-data/databases-and-software) and [research on spot-weld failure](https://saemobilus.sae.org/papers/a-novel-spot-weld-failure-prediction-methodology-safety-simulations-2021-26-0429).

Impact playback slows to 1/20 speed at first contact. Select **Dummy cam** or press V for two synchronized cabin feeds. Each row has its own camera. The feeds stack on portrait screens and sit side by side in wide layouts. Drag in either pane to look around and pinch or scroll there to zoom. **Trackside** returns to the exterior. Home resets the view. **Pause** or K freezes playback and sound. Use the timeline to scrub, select **Contact** or **Key event** to jump to the main action, or use the step buttons (comma and period) to move one playback frame. **Replay** restores the model. During a run, while paused or on the report, select **Back to tests** in the upper right or press Escape to choose another test. From the test list, select **Free Drive** in the upper left or press Escape again to leave the lab.

The **Simulated safety report** opens after barrier and side impacts. Tap its title to collapse or reopen it. It shows peak crush or intrusion, deployed bags and the peak movement of each dummy’s head relative to its seat during the restraint pulse. The score starts at five stars and drops one star per 75 mm of average head movement. Frontal tests deduct a star for each 400 mm of nose crush beyond 770 mm. Side tests deduct one per 200 mm of door intrusion. The minimum is one star. At 150 mph the animation reaches 1,630 mm of nose crush or 620 mm of door intrusion. These values and thresholds are game settings. The simulation uses authored deformation shapes and approximate dynamics. It cannot predict real-world safety or injury risk.

#### Driving controls and cameras

Select **Exterior** or **Cabin**, or press **V** to switch between them. Each wheel rolls along its own path. A shorter steering response and a smaller horizontal touch dead zone help with quick corrections. A low-speed steering model blends into a dynamic bicycle model with front and rear tire grip, yaw inertia and weight transfer. Brake before a tight bend. If the front tires slide wide, ease the steering and let the tires regain grip. Sound and track darkness respond to tire slip. The handling and suspension parameters are estimates for this simulation.

Cones tumble without damaging Pearl. Glancing contact with parked cars or barriers slows the car along the surface. Harder hits can dent a panel, scatter chips and knock off lower bumper trim or a side molding. The speaker button controls the impact, scrape and loose trim sounds as well as shifter clicks and driver comments. Damage is cosmetic and lasts for the current run. **Reset to start** repairs Pearl and restores the course. **Park** returns an undamaged car to the garage.

The simulated 2022 Hybrid SE cluster has an analog hybrid power meter and speedometer with fuel and coolant gauges and a 4.2-inch center display. The needles respond to acceleration and braking. Range and temperature are simulated.

Select **Cabin** or press **C** for the same seated view as Drive. Tap a visible interior door panel to open or close it. A drag still controls the view or the driving stick. Pinch the top half of the screen or scroll the mouse wheel to zoom. Look toward either door to check its live mirror. Choose **Cabin** again or press **Home** to recenter.

The driver releases the wheel with his right hand, grips the selector and shifts before Pearl moves. Coasting to a stop keeps the current gear engaged. Tap **Park** to stop, see the lever move into P and return to the garage. Shifting into **R** brings up a steady [hybrid warning hum](public/audio/CREDITS.txt) that is quieter inside the cabin and fades when Pearl leaves reverse. The white reversing lamps light up and the center display shows the view behind Pearl without moving the cabin camera. The cyan guides mark the straight path, the yellow guides respond to steering and the red line marks the near limit. Tap the display or choose **Rear camera** to enlarge the feed. Tap again to return.

Tap the speedometer or press **G** to try GPS. The endless grid has no coordinates, so the map searches briefly and shows **GPS not found**. In Cabin, tap the display to look closer or the upper-left bezel key to switch between GPS and Home. Reverse takes priority. The simulated search never requests your location. Regular Drive keeps its route map.

The raised exterior camera looks into turns and shows more road ahead. Release a drag while moving to ease back behind Pearl. The view stays put while stopped. The steering angle decreases at higher speeds. This simulation caps speed at 43 mph forward and 12 mph in reverse. **Reset to start** returns to the origin. **Park** slows Pearl to a stop and returns to the saved garage view. Escape closes the expanded GPS first, then parks. Select **Skip** or press Escape again to finish immediately. Practice runs leave the saved odometer unchanged.

Twin exhaust plumes follow the tailpipes during gasoline operation in Drive and Free Drive. The wake disperses with speed and clears during electric running. Impact runs cut off the exhaust at contact. The roof press and seat sled stay clear.

### Drive

Select **Drive** in the **Drive** menu to watch the driver walk up, wave and tell one of 20 original comic monologues before climbing into Pearl. The stories range from a stolen car in a dream to a constitutional crisis over a pair of running shoes. Each takes about half a minute, with the same deep British voice as Park. Captions, gestures and lip movements follow the recording. Drive shuffles its 20 stories independently of Park. Within a page session each story plays once per shuffle. Only the selected recording loads. The camera follows Pearl onto a simulated stretch of I-80 West.

Choose **Park** to slow down as the highway fades into the garage grid. The driver steps out, shuts the door and tells one of 20 original comic monologues about the unconscious, moral choices and taking life too seriously. Captions and gestures follow the narration. After the last line, the driver turns and walks away. The stories shuffle without repeating until all 20 have played. Only the selected recording loads. The camera stays outside throughout entry and exit and returns to your saved view after parking. **Skip** finishes either transition immediately. Reduced motion skips both sequences automatically.

**Controls** includes a **Garage sounds** switch for footsteps, driver dialogue, door latches, the hood release and the electric liftgate. Listen for the liftgate motor winding down and the final powered latch as the trunk closes. Garage sounds are on by default. Turn them off before starting a trip to enter Drive silently. The parked hybrid control is independent.

Once the driver is seated and the door closes, Pearl pulls away. On the open highway the standard build averages around the posted 60 mph limit, occasionally reaches 75 mph and rarely touches 80 mph. With **Sport** equipped, the automatic driver accelerates harder, passes more often and makes short bursts above 80 mph on the highway. Free Drive stays under your control. The driver slows for ramps, local streets and traffic. The highway eases up to 1.38× playback as it comes into view. The wheels, road and traffic share that faster clock. Try **Chase**, **Front**, **Cabin**, **Driver** or **Pedals**, then drag to look around. You can pause the simulation, expand it to fullscreen or choose **Park** to return to the previous garage view. With the canvas focused, Space pauses or resumes, Home restores the chase camera and Escape exits fullscreen or parks.

**Cabin** looks down the road from the driver's seat. Tap a visible door panel or pull to open it, then tap it in its new position to close it. The doors also work while paused. Parking restores the garage door positions. Turn up to 82° either way. Each mirror shows traffic from its own position. The left mirror covers the passing lane. The right mirror covers the truck and merge lane, then the center lane when Pearl pulls left to pass. Tap a mirror to zoom in and tap again to face forward. With the canvas focused, press **L**, **M** or **R** for left, center or right, then repeat the key to return.

In **Drive** with **Cabin** selected, tap the upper-left key beside the infotainment screen or press **G** to switch between the regular menu and GPS. Tap the map or press **Enter** to look closer, then repeat to return to the road. The map tracks Pearl along the simulated route, shows distances and turn signals, and dims at night or inside the tunnel. It uses no device location or online map service. Parking resets the display.

**Driver** looks back at the driver from the dashboard. The stylized 3D figure is modeled in code with a cropped haircut and browline glasses. He wears a heather-gray Patagonia full-zip fleece and black-and-white Nike Air Max 90s in the garage and on the road. Switch to **Pedals** to see the shoes as he accelerates and brakes. There is no portrait file or photo texture. The hands turn with the wheel, and the elbows follow the grips as Pearl passes and merges. With motion enabled the driver blinks and checks the next lane.

**Pedals** looks across the footwell. The right foot lets off the accelerator, moves to the brake and presses it in sync with deceleration and the brake lamps. It returns to the accelerator to regain speed. The two readings show simulated pedal travel. Both pedals release in Park.

Drive runs only when selected. It pauses the parked hybrid cycle, mutes the idle audio and leaves the saved ignition, odometer and maintenance log untouched. The scenery and traffic are generated locally when Drive first opens.

The highway follows the device’s local clock. Dawn runs from 5:30 to 6:30 AM and dusk from 5:30 to 6:30 PM. At night, streetlights, headlights and taillights illuminate the road. The garage keeps its studio lighting.

The first trip starts clear. With browser storage available, new trips rotate through clear skies, partly cloudy skies, overcast, rain and fog across reloads. Only one of every ten trips opens in rain. The icon beside the AM/PM clock shows the simulated weather. On longer trips, conditions change gradually about every 30 to 45 seconds. Rain brings wet pavement, windshield droplets, wipers and tire hiss. Reduced motion keeps the windshield clear and the wipers parked. Weather stays on the device and requires no location access.

Tap the speedometer in **Drive** to open a live schematic map. The 31.08 km (19.3 mi) loop compresses New York and New Jersey into a scenic tour. It starts on a New Jersey highway and passes the Statue of Liberty, Verrazzano-Narrows Bridge, Coney Island’s B&B Carousell and Wonder Wheel, Ocean Parkway, Prospect Park and Brooklyn Heights. The Brooklyn Bridge leads to One World Trade Center. The chase camera eases toward landmarks unless reduced motion is enabled. Drag to look around.

Watch for cyclists, joggers, pairs of walkers and people with dogs along the Coney Island boardwalk and Jersey City waterfront. Pedestrians gather at snack counters and ferry piers, pass storefronts and follow the sidewalks through the turns. Their clothes, hairstyles and accessories vary, and umbrellas come out in the rain.

Pearl takes the signed Midtown exit, waits for pedestrians and passes Central Park South, Gapstow Bridge and Columbus Circle. The Holland Tunnel has tiled walls, lane signals and waves of brake lights. Rain stays outside. On the Jersey City side, look for the gas stations, Chase tower, Colgate Clock and the historic terminal at Liberty State Park.

On two neighborhood blocks, Pearl signals, brakes at a red arrow, waits for crossing traffic and turns on green. The left and right turns lead to the suburbs. Pearl accelerates up the on-ramp, signals left and merges into a gap on I-80. The rest of the loop passes the Jersey Shore, Port Newark, Newark Airport, the Meadowlands and the Palisades with a view of the George Washington Bridge. On later laps Pearl takes the city exit when traffic allows.

Occasional captions come from Pearl’s driver and nearby motorists. A short horn tap may come from the side of the car that speaks. Sound-enabled trips load six compressed audio tracks with 73 spoken lines for Pearl’s driver, cabbies and other motorists. Browser speech is a fallback if a track cannot load or decode. Muting the trip keeps the captions.

The expressway has three lanes in each direction and ten signed interchanges inspired by New Jersey. Watch cars leave the right lane, wind around elevated loops, cross over the highway and merge in from ramps. Tractor-trailers, delivery trucks, cargo vans and pickups share the road with simplified models of the Camry XV80, 11th-generation Accord, sixth-generation CR-V and Focus Mk4. Faster drivers sometimes follow closely, signal into the center lane and pull left again to pass.

Pearl pulls away quietly in electric mode. The engine recording fades in as she accelerates and fades out as she slows for a light or returns to **Park**. Tap the **speaker** next to Pause to mute or unmute the current trip, including both monologues. The road mix adds tire and wind noise and the sound of the front and rear wheels crossing uneven pavement. Traffic sounds follow each passing car’s position and relative speed. Both interior cameras soften the outside noise. Pausing, covering the viewer or leaving the tab silences the drive. **Park** releases the audio.

Pearl checks for a gap in the left lane, signals, passes a slower vehicle, then signals right and merges once clear. The front, mirror and rear indicators flash in sync with the gauge arrows and a soft pulse inside the cabin. The timing depends on traffic. Braking brightens all three rear lamps and dips the nose slightly before Pearl returns to cruising speed. The high center lamp stays dimly lit between braking events to match the garage.

The highway moves relative to Pearl. Repeating road textures, instanced foliage, shared vehicle geometry and a reusable traffic pool keep the scene bounded. Lane spacing and relative speeds control traffic. The driving is automatic. Run `node --test src/drive/*.test.js src/model/*.test.js` to check spacing, indicators, braking, steering, hand placement, pedal travel, foot contact, head-turn limits, mirror alignment and pause behavior.

### Lights and hybrid idle

- **Hybrid** powers the front light guides, low beams and red rear running lights. The gray studio and faint half-meter floor grid stay at the same brightness through startup, shutdown and beam changes. **High beams** raises and brightens the projector beams while power is on. High beams reset on shutdown or returning to the overview. For this model, the center brake lamp under the spoiler glows with the taillights whenever Hybrid is on, including during Drive. The optical model approximates the Hybrid SE lighting shown in [Toyota’s 2022 RAV4 brochure](https://www.toyota.com/content/dam/toyota/brochures/pdf/2022/rav4_ebrochure.pdf#page=16).
- **Hybrid** starts the simulation with sound enabled by default. Pearl starts in EV mode for 8 to 12 seconds, then runs the gasoline engine for 45 to 75 seconds to warm up. After that, Pearl alternates between 90 to 180 seconds of electric standby and 30 to 55 seconds of engine operation to recharge the battery. These intervals vary for the demo. Real engine operation depends on conditions such as temperature and battery charge. Both exhaust outlets release condensation while the engine runs. Reduced-motion mode disables body vibration.
- **Sound** toggles hybrid audio. If the page loads with power already on, the browser may wait for a tap or keypress before starting playback. The hybrid simulation uses five small local audio clips. Hiding the page or leaving the overview stops the audio and pauses the simulation.

The **Hybrid** button and the cabin ignition control the same power setting. This browser remembers it when you return to the overview or reload the page. Returning from another section resumes the same phase with its remaining time. Reloading with power on starts in quiet EV mode with the screens already lit. If browser storage is blocked, the setting lasts until you reload.

The gauges, infotainment and climate displays wake on startup and go dark on shutdown. The simulated gauges and center screen distinguish engine operation from EV standby. The clock uses the viewing device’s local time. Reduced motion skips the initial title transition, rotation hint, automatic rotation and instrument startup fade.

The 2.5 L idle simulation blends [CC0 Toyota Prius C recordings by buddhafish](public/audio/CREDITS.txt) with a synthesized inline-four rhythm around 1,110 rpm. The audio mix plays at a low level, with softened start and stop sounds. The tuning reference is the [RAV4 Hybrid warm inspection-mode range](https://estimateca.mymitchell.com/t3Portal/document/rm/RM3510U/xhtml/RM1000000020BFF.html?hashId=RM1000000020BFF&linkId=d1347e1621). Actual running speed varies. The viewer has no connection to the car or its remote controls.

## Service log

The [service log](https://wyu6609.github.io/pearl-garage/service-log/) supports search, filtering by service, shop and year, and sorting by any visible column. Select a row for the work performed, available charges and record notes. On phones, expand the row to see amounts.

### Amounts

For an approved service without a final payment receipt, the log labels the approved estimate separately and exports it as `approvedAmount`. Missing charges do not imply free service. The initial purchase entry retains the date and mileage only, with no purchase amount.

## Records and privacy

Historical entries come from service documents and owner records. Each entry indicates whether the visit or work is confirmed, estimated, or inferred. The next-service date uses the recorded mileage, a 5,000-mile interval and an editable annual driving estimate. The dashboard does not book appointments or connect to a vehicle.

Toyota Service History supplies dealer visit dates and mileage. Years come from dated records and the odometer sequence. Visit details retain conflicting invoice readings. A visit alone does not establish what work was done or paid for. For the suspected tire installation, the export keeps the actual odometer blank and includes a separate estimate based on the two surrounding Toyota readings.

The repository and published history are public. Keep personal identifiers, original invoices and private links out of source files. Mileage edits and added services stay in the current browser on this device. A new service with a higher odometer reading on or after the last reading date also updates the local odometer. Use **Export** in the service log to keep a JSON backup.

The vehicle image was supplied by the owner. The app icon and workshop images are illustrations. The shared-link preview shows the RAV4 in Exploded View with the inspection controls and omits the owner's records. This independent project is unaffiliated with Toyota.

## Local development

Use Node.js 24. Run `npm ci` and `npm run dev` to start the development server. To preview a production build, run `npm run build` followed by `npm run preview`.

The build creates static entries for `explodedview/`, `service-log/`, `health/` and `recall/` so these pages support direct links and refreshes. Old hash links resolve to their matching pages.

## Deployment notes

Both sites build and publish automatically on pushes to `main`. Each host builds from source, so you can leave the generated `docs/` files out of your commits.

| Host | Live site | Deployed commit |
| --- | --- | --- |
| Netlify | [pearlgarage.netlify.app](https://pearlgarage.netlify.app/) | [Check revision](https://pearlgarage.netlify.app/revision.txt) |
| GitHub Pages | [wyu6609.github.io/pearl-garage](https://wyu6609.github.io/pearl-garage/) | [Check revision](https://wyu6609.github.io/pearl-garage/revision.txt) |

The two revisions match once both deployments finish. If they differ, check the [GitHub Pages workflow](https://github.com/wyu6609/pearl-garage/actions/workflows/pages.yml) and the [Netlify deploy history](https://app.netlify.com/projects/pearlgarage/deploys).
