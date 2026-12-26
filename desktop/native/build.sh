#!/bin/sh
# Builds ea-blur.so from ea-blur.c. Only needed after changing the .c file; commit both.
cd "$(dirname "$0")" || exit 1
cc -std=gnu11 -O2 -Wall -Wextra -Werror -fPIC -shared -fvisibility=hidden -fno-stack-protector -U_FORTIFY_SOURCE \
  -Wl,-z,now,-z,relro,-soname,ea-blur.so,--as-needed,--build-id=none -s -o ea-blur.so ea-blur.c || exit 1
# it has to load on older systems too: nothing newer than glibc 2.17
objdump -T ea-blur.so | grep -o 'GLIBC_[0-9.]*' | sort -uV | tail -1
ls -l ea-blur.so
