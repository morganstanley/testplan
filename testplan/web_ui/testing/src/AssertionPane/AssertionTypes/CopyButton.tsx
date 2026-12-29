import { Button } from "reactstrap";
import CopyToClipboard from "react-copy-html-to-clipboard";

/**
 * Component that renders the buttons of copy html to clipboard.
 */
function CopyButton({ value }: { value: string }) {
  return (
    <CopyToClipboard text={value} options={{ asHtml: true }}>
      <Button outline color="secondary" size="sm" active={false}>
        Copy
      </Button>
    </CopyToClipboard>
  );
}

export default CopyButton;
