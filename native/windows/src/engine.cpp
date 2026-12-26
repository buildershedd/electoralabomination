#include "engine.h"

bool Engine::start(const std::wstring &folder, const std::string &lang) {
  SECURITY_ATTRIBUTES sa = { sizeof sa, nullptr, TRUE };
  HANDLE childIn, childOut;
  if (!CreatePipe(&childIn, &in, &sa, 0) || !CreatePipe(&out, &childOut, &sa, 1 << 16)) return false;
  SetHandleInformation(in, HANDLE_FLAG_INHERIT, 0);
  SetHandleInformation(out, HANDLE_FLAG_INHERIT, 0);
  STARTUPINFOW si = {};
  si.cb = sizeof si;
  si.dwFlags = STARTF_USESTDHANDLES;
  si.hStdInput = childIn;
  si.hStdOutput = childOut;
  si.hStdError = childOut;
  PROCESS_INFORMATION pi = {};
  std::wstring node = folder + L"\\node.exe", command = L"\"" + node + L"\" \"" + folder + L"\\host.js\"";
  // Node 13 refuses Windows newer than it knew of unless told not to mind
  SetEnvironmentVariableW(L"NODE_SKIP_PLATFORM_CHECK", L"1");
  BOOL ok = CreateProcessW(node.c_str(), &command[0], nullptr, nullptr, TRUE, CREATE_NO_WINDOW, nullptr, folder.c_str(), &si, &pi);
  CloseHandle(childIn);
  CloseHandle(childOut);
  if (!ok) return false;
  CloseHandle(pi.hThread);
  process = pi.hProcess;
  call("init", { lang });
  return error.empty();
}

std::string Engine::call(const std::string &name, const json &args) {
  error.clear();
  json line = json::array({ name });
  for (auto &a : args) line.push_back(a);
  std::string send = line.dump(-1, ' ', false, json::error_handler_t::replace) + "\n";
  DWORD n = 0;
  for (size_t at = 0; at < send.size(); at += n)
    if (!WriteFile(in, send.data() + at, (DWORD)(send.size() - at), &n, nullptr)) {
      error = "the engine has stopped";
      return "";
    }
  size_t end, seen = 0;
  while ((end = buffered.find('\n', seen)) == std::string::npos) {
    char chunk[65536];
    seen = buffered.size();
    if (!ReadFile(out, chunk, sizeof chunk, &n, nullptr) || !n) {
      error = "the engine has stopped";
      return "";
    }
    buffered.append(chunk, n);
  }
  json answer = json::parse(buffered.begin(), buffered.begin() + end, nullptr, false);
  buffered.erase(0, end + 1);
  if (!answer.is_array() || answer.empty()) {
    error = "the engine answered nonsense";
    return "";
  }
  if (answer.size() > 1) error = answer[1].get<std::string>();
  const json &r = answer[0];
  if (r.is_string()) return r.get<std::string>();
  return r.is_null() ? "" : r.dump();
}

json Engine::get(const std::string &name, const json &args) {
  std::string s = call(name, args);
  json j = s.empty() ? json() : json::parse(s, nullptr, false);
  return j.is_discarded() ? json() : j;
}

void Engine::stop() {
  if (!process) return;
  call("save");
  CloseHandle(in);
  if (WaitForSingleObject(process, 3000) != WAIT_OBJECT_0) TerminateProcess(process, 0);
  CloseHandle(out);
  CloseHandle(process);
  process = nullptr;
}
