# Election night

[Documentation home](../README.md)

In President mode, **Watch election night** opens a simulated broadcast of the count; **Real-time
election night** shows the same count on the normal page, at the speed of the clock. They are under the
headline; in Aero on the ribbon's Home tab, in Decision Maker under the map.

## The broadcast

A 16:9 picture (laid out at 1920×1080, scaled to fit) of a studio in 3D. The hosts are modelled people who
blink, talk, gesture, look at each other and react: the anchor at the desk, the data analyst at a touch
wall, the analyst beside the anchor. Round them are a video wall with the two leaders and their electoral
votes, a raised map on the floor (states stand up as they report and as they are projected, under a beam
of light), rigged lights and several cameras. Each look has its own people and set. **Studio** is a US network's
decision night: tilted "projected winner" panels, and the Theo Cam, a camera of his own on the man at the wall
(Big Board has one too). **Alert Desk** is a cable channel's: a tote board down the side, a flag wall and flashing
alerts in chrome. **Central Broadcast** has a painted lake and velvet curtains. **Neon Stream** isn't a studio but a
shared screen: a synthwave holding picture, then a results page, with the chat beside it.

The night runs from 6 PM to 2 AM Eastern: polls close state by state at their real times, each state's
count climbs in batches, and early votes, election-day votes and late mail lean the way they really do
until the count finishes. A state is projected only when its outcome can no longer change, so projections
are never wrong. The presenters (anchor Marion, analyst Theo, reporter Rosa) and the network are
fictional.

On screen: the race for the majority, the clock, the speaker's lower third, the race to watch, a list of
the closest races, the results crawl, and projections that wipe across the picture (one state, a whole
wave, or the winner of the presidency). Moments are picked from what happens: countdowns, first votes,
mega calls, landslides, photo finishes, flips from 2024, upsets, third-party wins, lead changes, states
too early or too close to call, big batches of votes, another network calling a state before this one,
round numbers of electoral votes, recounts, the presidency (confetti and fireworks) and no majority.
The other hosts answer back when there's room.

A device without WebGL 2, or one too slow even with lighter effects and a smaller picture, gets the
flat drawn studio instead.

### Controls

Play, pause, restart, speed (½× to 16×), a scrubbable timeline, previous/next moment and full screen.
**Lighter effects** turns off shadows, reflections and glow, and switches on by itself if the picture runs
below 24 frames a second.

### The polling miss

The **polling miss** (−20 to +20 points) treats your scenario as the polls and sets how far, and
which way, the real result lands from them. Polls miss together: the whole country moves, a
"lopsided" error over- or understates how one-sided each state is, each region shares an error,
and each state adds a smaller one. At 0 every state ends exactly on your scenario; about 3 points is
a typical presidential miss. Each night has a number: the same number and miss give the same night;
**Re-roll** picks another.

### Customize

**Customize** takes a network logo (replacing the network's name on screen) and a picture for each
presenter, used as just the head (standing where the face would be) or as the whole figure (a picture
with a transparent background makes a cut-out).

### Pre-render and save a video

**Pre-render** draws the whole night ahead of time and encodes it into a video (H.264 in MP4, or
VP9/VP8 in WebM): 540p at 24 fps, or 720p or 1080p at 30 fps. It then plays back smoothly however
slow the device is, and **Save video** downloads it.

### The voice

Captions are always on. **Read captions aloud** reads them with the device's own voices where it has
one for the language, or with the voice built into the page: a small formant synthesiser with
letter-to-sound rules for English, Spanish, German, French, Italian, Russian, Hebrew, Latin, Old
English, Korean, Japanese, Tagalog and Hawaiian. Numbers and clock times are read the local way.

## Real-time election night

The same night (same number and polling miss) counted at the speed of the clock, a minute of night
per real minute unless sped up. The whole page shows the count so far: called places in full colour,
places still counting in their leader's lighter shade, places whose polls are open blank. A strip at
the top shows live or final, the clock, the latest news and the clock controls. The clock keeps
running against real time while the page is closed, as a live results site would.

## Mystery

With **Mystery** on, the page hides the results until the broadcast or the real-time page reaches
the end, so you can watch the night without knowing the outcome.
