import type { JSX } from "react";
import { Button, Kbd } from "../../components/ui";

export function ShortcutHelp(props: { onClose(): void }): JSX.Element {
  return (
    <div className="review-help-backdrop">
      <div
        className="review-help"
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-help-title"
      >
        <h2 id="review-help-title">Keyboard shortcuts</h2>
        <table className="ts-table">
          <tbody>
            <tr>
              <th scope="row">
                <Kbd>Enter</Kbd>
              </th>
              <td>Accept the AI suggestion</td>
            </tr>
            <tr>
              <th scope="row">
                <Kbd>1</Kbd>–<Kbd>5</Kbd>
              </th>
              <td>Choose a label</td>
            </tr>
            <tr>
              <th scope="row">
                <Kbd>1</Kbd>–<Kbd>7</Kbd>
              </th>
              <td>Choose a reason (after picking another label)</td>
            </tr>
            <tr>
              <th scope="row">
                <Kbd>Esc</Kbd>
              </th>
              <td>Back, or leave the note box</td>
            </tr>
            <tr>
              <th scope="row">
                <Kbd>n</Kbd>
              </th>
              <td>Add or edit a note</td>
            </tr>
            <tr>
              <th scope="row">
                <Kbd>j</Kbd> / <Kbd>k</Kbd>
              </th>
              <td>Next / previous item</td>
            </tr>
            <tr>
              <th scope="row">
                <Kbd>o</Kbd>
              </th>
              <td>Open the first source</td>
            </tr>
            <tr>
              <th scope="row">
                <Kbd>u</Kbd> or <Kbd>Ctrl+Z</Kbd>
              </th>
              <td>Undo the last label</td>
            </tr>
            <tr>
              <th scope="row">
                <Kbd>?</Kbd>
              </th>
              <td>Show or hide this list</td>
            </tr>
          </tbody>
        </table>
        <Button onClick={props.onClose}>Close</Button>
      </div>
    </div>
  );
}
