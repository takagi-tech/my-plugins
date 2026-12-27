// 右横のマスコットの下に出すボタン。押されたら register.tsx に知らせる。
export default function Button(props: any, surface: any) {
  const { Text } = surface.elements
  surface.onPointer((event: any) => {
    if (event.type === 'down') {
      surface.post({ isPressed: true })
    }
  })
  return <Text bold color={props.color} backgroundColor={props.background}>{props.label}</Text>
}
