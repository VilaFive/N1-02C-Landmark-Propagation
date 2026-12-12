import { initSandbox } from "./sandbox.js";

document.querySelectorAll("button.copy").forEach(button => {
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = "Đã chép";
    } catch {
      button.textContent = "Chọn và chép thủ công";
    }
    setTimeout(() => (button.textContent = "Sao chép"), 2000);
  });
});

const sandbox = document.getElementById("sandbox");
if (sandbox) initSandbox(sandbox);
