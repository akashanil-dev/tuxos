/**
 * Every command an installable package provides. The manifest loads with the desktop, so it uses this short list
 * instead of the package catalog; a test keeps the two the same.
 */
export const PACKAGE_COMMANDS = ('lolcat cmatrix tree hello cowsay sl neofetch fortune jq figlet toilet boxes nyancat cbonsai hangman worm rain '
  + 'morse pig rot13 batcat rg fdfind eza tldr bc file zip unzip htop btop bashtop bpytop bastet ninvaders ncdu fzf git').split(' ');
