export function removeCredentialQuery(input: string) {
  const url = new URL(input);
  url.searchParams.delete("invite");
  url.searchParams.delete("access");
  url.searchParams.delete("device");
  return `${url.pathname}${url.search}${url.hash}`;
}
