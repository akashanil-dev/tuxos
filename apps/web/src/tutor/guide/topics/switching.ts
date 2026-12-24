import type { Topic } from '../types';

export const SWITCHING: Topic[] = [
  {
    id: 'from-windows', title: 'My Windows apps and games', app: 'from-windows',
    ask: ['windows games on linux', 'does excel work on linux', 'does word work on linux', 'adobe on linux', 'play games on linux', 'does photoshop run on linux', 'microsoft office on linux', 'will my programs work on linux', 'replacement for a windows program', 'steam on linux', 'coming from windows', 'play fortnite on linux'],
    text: 'Open **Coming from Windows?** and look up what you use. In short: Chrome, Firefox, Discord, Spotify, VLC, Steam and VS Code run on Linux. Most Steam games work; some online games block Linux through their anti-cheat. '
      + 'Microsoft Office and Adobe apps are not made for Linux, so you would use their web versions or an alternative such as LibreOffice or GIMP.',
    related: ['choose-distro', 'install-linux', 'why-linux'],
  },
  {
    id: 'choose-distro', title: 'Choosing a distribution', app: 'try-linux',
    ask: ['which distro should i use', 'easiest linux to start with', 'best distro for beginners', 'linux mint or ubuntu', 'mint or fedora', 'what is a distribution', 'distro for gaming', 'distro for an old computer', 'recommend a linux'],
    text: 'A distribution is Linux packed with a desktop and apps. Coming from Windows, **Linux Mint** is a comfortable first choice; Ubuntu and Fedora are good ones too. '
      + 'Open **Try Linux** for four questions and a suggestion. You can try each from a USB stick before deciding.',
    related: ['install-linux', 'from-windows', 'package-practice'],
  },
  {
    id: 'install-linux', title: 'Installing Linux for real', app: 'try-linux',
    ask: ['install linux on my computer', 'does installing linux erase my disk', 'make a live usb', 'dual boot windows and linux', 'replace windows', 'get rid of windows', 'switch to linux', 'try linux from usb', 'keep windows next to linux'],
    text: 'TuxOS changes nothing on your computer; **Try Linux** links the official guides for the real thing. The usual way: 1) back up your files to another drive, 2) put a distribution on a USB stick, '
      + '3) start from it and check Wi-Fi, sound and sleep, 4) only then install. You can keep Windows and choose at start-up. Replacing Windows erases the disk.',
    related: ['choose-distro', 'from-windows'],
  },
  {
    id: 'why-linux', title: 'Why Linux?', app: 'from-windows',
    ask: ['why use linux', 'what makes linux special', 'what is linux', 'is linux free', 'linux versus windows', 'linux vs windows', 'is linux hard', 'advantages of linux', 'benefits of linux over windows', 'is linux better than windows'],
    text: 'Linux is a free, open operating system: no licence to buy, no adverts, and you decide what it looks like and when it updates. It runs well on older computers, and most servers and every Android phone use it. '
      + 'The honest downsides: some Windows programs and a few online games do not run. **Coming from Windows?** shows which.',
    related: ['from-windows', 'choose-distro', 'learn-linux'],
  },
];
