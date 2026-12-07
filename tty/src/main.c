#include "cli.h"
#include "tui.h"

#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(int argc, char **argv) {
  const char *cmd;
  if (argc < 2) {
    if (isatty(STDOUT_FILENO) && isatty(STDIN_FILENO)) return cmd_tui();
    cmd_help();
    return 0;
  }
  cmd = argv[1];
  if (!strcmp(cmd, "help") || !strcmp(cmd, "--help") || !strcmp(cmd, "-h")) {
    cmd_help();
    return 0;
  }
  if (!strcmp(cmd, "tui")) return cmd_tui();
  if (!strcmp(cmd, "check")) return cmd_check();
  if (!strcmp(cmd, "run")) return cmd_run(argc - 2, argv + 2);
  /* a bare flag is a run: ea --chamber house */
  if (cmd[0] == '-') return cmd_run(argc - 1, argv + 1);
  fprintf(stderr, "unknown command %s\n", cmd);
  cmd_help();
  return 2;
}
