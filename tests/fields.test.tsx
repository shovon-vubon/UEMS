// @vitest-environment jsdom
import { it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Field } from "../src/common";
it("exposes the field label independently of select options", () => {
  render(
    <Field name="Role">
      <select>
        <option>Viewer</option>
        <option>Editor</option>
      </select>
    </Field>,
  );
  expect(screen.getByRole("combobox", { name: "Role" })).toBeTruthy();
});
