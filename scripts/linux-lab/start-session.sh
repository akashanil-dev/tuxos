#!/bin/sh
# Run on the controlling terminal before dropping privileges to the lab user.
if [ ! -f /var/lib/tuxos/password-set ]; then
    printf 'Choose a separate Linux Lab password for tux. Do not use your TuxOS account password.\n'
    printf 'Nothing appears while you type. Enter the password twice.\n\n'
    until passwd tux; do
        printf '\nPassword setup was not completed. Please try again.\n'
    done
    touch /var/lib/tuxos/password-set
    printf '\nPassword set. Use Save session to keep it with your workspace.\n'
fi
exec /sbin/runuser --login tux
