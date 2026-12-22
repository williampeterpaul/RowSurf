import { Button, Center, Stack, Text, Title } from '@mantine/core';
import { Link } from 'wouter';

const NotFound = () => (
  <Center mih='100dvh'>
    <Stack align='center' gap='xs' ta='center'>
      <Title order={1}>404</Title>
      <Text c='dimmed'>This page could not be found.</Text>
      <Button component={Link} href='~/' variant='subtle' mt='md'>
        Go home
      </Button>
    </Stack>
  </Center>
);

export default NotFound;
