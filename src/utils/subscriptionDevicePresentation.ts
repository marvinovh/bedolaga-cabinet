type DevicePresentation = {
  block_id?: string | null;
  local_name?: string | null;
  device_model?: string | null;
  platform?: string | null;
};

// The server matches block_id to the exact device on this subscription.
// Model, alias and platform are not device identities.
export function registeredUnblockedDevices<T extends Pick<DevicePresentation, 'block_id'>>(
  devices?: ReadonlyArray<T>,
): T[] {
  return devices?.filter((device) => !device.block_id) ?? [];
}

export function subscriptionDevicePreviewNames(devices?: ReadonlyArray<DevicePresentation>): string[] {
  return registeredUnblockedDevices(devices)
    .map((device) => device.local_name || device.device_model || device.platform)
    .filter((name): name is string => Boolean(name));
}
