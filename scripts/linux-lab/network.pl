#!/usr/bin/perl
# Give eth0 the fixed address the emulator expects. The image has perl but no ip or ifconfig, and those would not
# fit in its size budget.
use strict; use warnings; use Socket;
socket(my $s, AF_INET, SOCK_DGRAM, 0) or die "socket: $!\n";
sub address { pack('S n a4 x8', AF_INET, 0, inet_aton($_[0])) }
sub set { my ($request, $data) = @_; ioctl($s, $request, $data) or die sprintf("network request %x: %s\n", $request, $!) }
my $card = pack('a16', 'eth0');
set(0x8916, $card . address('192.168.86.100'));                      # SIOCSIFADDR
set(0x891c, $card . address('255.255.255.0'));                       # SIOCSIFNETMASK
set(0x8914, $card . pack('S x14', 0x41));                            # SIOCSIFFLAGS: up, running
set(0x890b, pack('x4') . address('0.0.0.0') . address('192.168.86.1') . address('0.0.0.0') . pack('S x40', 3)); # SIOCADDRT: default route
