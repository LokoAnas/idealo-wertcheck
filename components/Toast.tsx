import { Icon } from "./Icon";

export function Toast({ message = "Done" }: { message?: string }) {
  return (
    <div className="wc-toast" role="status">
      <Icon name="check" size={18} />
      {message}
    </div>
  );
}
