import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { GetUpdates } from "@/components/GetUpdates";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function reply(status: string, code = 200) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: code < 300, status }), { status: code }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function submit(email: string) {
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: email } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /get updates/i }));
  });
}

test("sends the email to the waitlist and thanks them", async () => {
  const fetchMock = reply("joined");
  render(<GetUpdates source="title" />);
  await submit("coach@example.com");
  expect(fetchMock).toHaveBeenCalledWith("/api/waitlist", expect.objectContaining({ method: "POST" }));
  const sent = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
  expect(sent).toMatchObject({ email: "coach@example.com", website: "" });
  expect(await screen.findByText(/you're on the list/i)).toBeInTheDocument();
  expect(screen.queryByLabelText(/email/i)).toBeNull();
});

test("someone already on the list is told so, kindly", async () => {
  reply("already");
  render(<GetUpdates source="title" />);
  await submit("coach@example.com");
  expect(await screen.findByText(/already on the list/i)).toBeInTheDocument();
});

test("a bad email or a server problem shows a message and keeps the form", async () => {
  reply("invalid", 400);
  render(<GetUpdates source="title" />);
  await submit("nope@nope");
  expect(await screen.findByRole("alert")).toHaveTextContent(/check that email/i);
  expect(screen.getByLabelText(/email/i)).toBeInTheDocument();

  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
  await submit("coach@example.com");
  expect(await screen.findByRole("alert")).toHaveTextContent(/couldn.t sign you up/i);
});
